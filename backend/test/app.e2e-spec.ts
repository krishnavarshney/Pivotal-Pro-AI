import { JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { randomBytes, randomUUID } from 'crypto';
import { once } from 'events';
import {
  createServer,
  request as httpRequest,
  type IncomingMessage,
  type RequestListener,
} from 'http';
import type { AddressInfo } from 'net';
import request from 'supertest';
import { gunzipSync, gzipSync } from 'zlib';

process.env.AUTH_RATE_LIMIT_PER_MINUTE = '1000';
process.env.RATE_LIMIT_PER_MINUTE = '10000';
process.env.MAX_DATASET_UNCOMPRESSED_MB = '2';
process.env.MAX_STORAGE_MB_PER_USER = '1';
process.env.AI_DAILY_REQUESTS_PER_USER = '2';
process.env.GEMINI_API_KEY = '';
process.env.API_KEY = '';
process.env.JWT_SECRET ||= randomUUID();

if (!/test/.test(process.env.DATABASE_URL ?? '')) {
  throw new Error(
    'These tests delete all data. Point DATABASE_URL at a database with "test" in its name.',
  );
}

// The real one, except where a test gives it one answer
jest.mock('../src/proxy/safe-fetch', () => {
  const actual = jest.requireActual<typeof import('../src/proxy/safe-fetch')>(
    '../src/proxy/safe-fetch',
  );
  return { ...actual, safeFetch: jest.fn(actual.safeFetch) };
});

import { AiService } from '../src/ai/ai.service';
import { AppModule } from '../src/app.module';
import { AuthService } from '../src/auth/auth.service';
import { MailService } from '../src/auth/mail.service';
import { configureApp } from '../src/app.setup';
import { DataSourcesService } from '../src/data-sources/data-sources.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { safeFetch } from '../src/proxy/safe-fetch';

type Agent = ReturnType<typeof request.agent>;

describe('API', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let alice: Agent;
  let mallory: Agent;
  const workspaceId = randomUUID();
  const pageId = randomUUID();
  const rows = [
    { region: 'North', sales: 10 },
    { region: 'South', sales: 20 },
  ];
  const gz = (value: unknown) => gzipSync(JSON.stringify(value));

  const signUp = async (name: string) => {
    const agent = request.agent(app.getHttpServer());
    await agent
      .post('/api/auth/register')
      .send({ name, email: `${name}@Example.com`, password: 'correct horse' })
      .expect(201);
    return agent;
  };
  const upload = (agent: Agent, id: string, body: Buffer, count = 2) =>
    agent
      .put(`/api/data-sources/${id}/data?rows=${count}`)
      .set('Content-Type', 'application/gzip')
      .send(body);
  const createSource = async (agent: Agent) =>
    (
      await agent
        .post('/api/data-sources')
        .send({
          workspaceId,
          name: 'sales.csv',
          type: 'file',
          fields: { dimensions: [], measures: [] },
        })
        .expect(201)
    ).body.id as string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({
      bodyParser: false,
      logger: false,
    });
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    await prisma.$executeRaw`TRUNCATE "User", "Provider", "SystemConfig" CASCADE`;
    alice = await signUp('alice');
    mallory = await signUp('mallory');
    await alice
      .post('/api/workspaces')
      .send({ id: workspaceId, name: 'Work' })
      .expect(201);
    await alice
      .post('/api/pages')
      .send({ id: pageId, workspaceId, name: 'Page 1' })
      .expect(201);
  });
  afterAll(async () => {
    await prisma.$executeRaw`TRUNCATE "SystemConfig"`; // sign-ups are closed by now
    await app.close();
  });

  describe('auth', () => {
    it('sets an HttpOnly cookie, ignores email case, and never returns the password hash', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'ALICE@example.com', password: 'correct horse' })
        .expect(200);
      expect(res.headers['set-cookie'][0]).toMatch(/HttpOnly/);
      const profile = await alice.get('/api/auth/profile').expect(200);
      expect(profile.body).toMatchObject({ name: 'alice', role: 'USER' });
      expect(JSON.stringify(profile.body)).not.toMatch(/passwordHash|aiConfig/);
    });

    it('rejects wrong passwords, duplicates and self-assigned roles', async () => {
      const http = request(app.getHttpServer());
      await http
        .post('/api/auth/login')
        .send({ email: 'alice@example.com', password: 'nope' })
        .expect(401);
      await http
        .post('/api/auth/register')
        .send({
          name: 'x',
          email: 'alice@example.com',
          password: 'correct horse',
        })
        .expect(409);
      const eve = request.agent(app.getHttpServer());
      await eve
        .post('/api/auth/register')
        .send({
          name: 'eve',
          email: 'eve@example.com',
          password: 'correct horse',
          role: 'ADMIN',
        })
        .expect(201);
      expect((await eve.get('/api/auth/profile')).body.role).toBe('USER');
    });

    it.each([
      '/api/workspaces',
      '/api/pages',
      '/api/widgets',
      '/api/data-sources',
      '/api/ai/config',
      '/api/admin/overview',
    ])('%s needs a session', (path) =>
      request(app.getHttpServer()).get(path).expect(401),
    );

    it('blocks the outbound proxy and AI for anonymous callers', async () => {
      await request(app.getHttpServer())
        .post('/api/proxy')
        .send({ url: 'https://example.com' })
        .expect(401);
      await request(app.getHttpServer())
        .post('/api/ai/generate')
        .send({ provider: 'gemini', messages: [] })
        .expect(401);
    });

    // No Twilio here, so make the row that verify-otp would and sign its session
    const phoneSignUp = async (phoneNumber: string) => {
      const { id } = await prisma.user.create({
        data: {
          phoneNumber,
          email: `${phoneNumber}@phone.invalid`,
          name: 'Mobile User',
          passwordHash: '',
        },
      });
      return `jwt=${app.get(JwtService).sign({ sub: id })}`;
    };
    const complete = (cookie: string, email: string) =>
      request(app.getHttpServer())
        .post('/api/auth/complete-profile')
        .set('Cookie', cookie)
        .send({ name: 'Pat', email, password: 'phone horse 1' });
    const logIn = (email: string, password: string) =>
      request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, password });
    // Later tests count the users
    afterAll(() =>
      prisma.user.deleteMany({ where: { phoneNumber: { not: null } } }),
    );

    it('does not let complete-profile change a normal account', async () => {
      await alice
        .post('/api/auth/complete-profile')
        .send({
          name: 'x',
          email: 'taken-over@example.com',
          password: 'new password 1',
        })
        .expect(403);
      await logIn('alice@example.com', 'correct horse').expect(200);
    });

    it('lets a phone account complete its profile once', async () => {
      const cookie = await phoneSignUp('+919876500001');
      await complete(cookie, 'ALICE@example.com').expect(409);
      await complete(cookie, 'pat@example.com').expect(200);
      await logIn('pat@example.com', 'phone horse 1').expect(200);
      await complete(cookie, 'pat2@example.com').expect(403);
    });

    it('lets only one of two requests at once complete a profile', async () => {
      const cookie = await phoneSignUp('+919876500002');
      const results = await Promise.all([
        complete(cookie, 'sam@example.com'),
        complete(cookie, 'sam2@example.com'),
      ]);
      expect(results.map((res) => res.status).sort()).toEqual([200, 403]);
    });
  });

  describe('passwords and sessions', () => {
    const reset = (token: string, password: string) =>
      request(app.getHttpServer())
        .post('/api/auth/reset-password')
        .send({ token, password });
    const logIn = async (password: string) => {
      const agent = request.agent(app.getHttpServer());
      await agent
        .post('/api/auth/login')
        .send({ email: 'rita@example.com', password })
        .expect(200);
      return agent;
    };
    let here: Agent;
    let id: string;
    beforeAll(async () => {
      here = await signUp('rita');
      id = (await here.get('/api/auth/profile')).body.id;
    });
    afterAll(() => prisma.user.delete({ where: { id } }));

    it('signs out other devices, and a new password does too', async () => {
      let other = await logIn('correct horse');
      await here.post('/api/auth/sign-out-others').expect(200);
      await other.get('/api/auth/profile').expect(401);
      const profile = await here.get('/api/auth/profile').expect(200);
      expect(profile.body).not.toHaveProperty('sessionVersion');

      other = await logIn('correct horse');
      await here
        .post('/api/auth/password')
        .send({
          currentPassword: 'correct horse',
          newPassword: 'second horse',
        })
        .expect(200);
      await other.get('/api/auth/profile').expect(401);
      await here.get('/api/auth/profile').expect(200);
    });

    it('resets with a link once, and the link is not a session', async () => {
      const token = await app.get(AuthService).createResetToken(id);
      await request(app.getHttpServer())
        .get('/api/auth/profile')
        .set('Cookie', `jwt=${token}`)
        .expect(401);
      await reset(token, 'short').expect(400);
      const results = await Promise.all([
        reset(token, 'third horse 1'),
        reset(token, 'third horse 2'),
      ]);
      expect(results.map((res) => res.status).sort()).toEqual([200, 400]);
      await here.get('/api/auth/profile').expect(401);

      // Neither a session nor a link that is too old works as one
      const jwt = app.get(JwtService);
      await reset(jwt.sign({ sub: id, v: 3 }), 'fourth horse').expect(400);
      const old = jwt.sign(
        { sub: id, v: 3 },
        { audience: 'password-reset', expiresIn: -1 },
      );
      await reset(old, 'fourth horse').expect(400);
    });

    it('sends the link to the address of the account, and answers the same for an unknown one', async () => {
      const sent = jest
        .spyOn(app.get(MailService), 'sendReset')
        .mockResolvedValue();
      const ask = (email: string) =>
        request(app.getHttpServer())
          .post('/api/auth/forgot-password')
          .send({ email })
          .expect(200);
      const known = await ask('RITA@example.com');
      const unknown = await ask('nobody@example.com');
      expect(unknown.body).toEqual(known.body);
      await new Promise((resolve) => setTimeout(resolve, 200));
      expect(sent.mock.calls.map(([to]) => to)).toEqual(['rita@example.com']);
      await reset(sent.mock.calls[0][1], 'fifth horse').expect(200);
      await logIn('fifth horse');
      sent.mockRestore();
    });
  });

  describe('sharing a page', () => {
    const page = { name: 'Page 1', widgets: [] };
    const url = `/api/pages/${pageId}/share`;
    const share = (agent: Agent, days = 7, body = gz(page)) =>
      agent
        .put(`${url}?days=${days}`)
        .set('Content-Type', 'application/gzip')
        .send(body);
    const visit = (token: string) =>
      request(app.getHttpServer()).get(`/api/shared/${token}`);

    it('can be read by anyone with the link until it is turned off', async () => {
      expect((await alice.get(url).expect(200)).body.share).toBeNull();
      const { token } = (await share(alice).expect(200)).body.share;
      expect(token).toMatch(/^[\w-]{32}$/);
      const res = await visit(token).expect(200);
      expect(res.body).toEqual(page);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.headers['x-robots-tag']).toBe('noindex');

      // Sharing again keeps the link
      const changed = gz({ ...page, name: 'Changed' });
      expect((await share(alice, 0, changed)).body.share).toMatchObject({
        token,
        expiresAt: null,
      });
      expect((await visit(token)).body.name).toBe('Changed');

      await alice.delete(url).expect(204);
      await visit(token).expect(404);
    });

    it('belongs to the owner of the page, and ends on time or with the account', async () => {
      await mallory.get(url).expect(404);
      await share(mallory).expect(404);
      await mallory.delete(url).expect(404);
      await request(app.getHttpServer()).get(url).expect(401);

      const { token } = (await share(alice)).body.share;
      const where = { email: 'alice@example.com' };
      await prisma.user.update({ where, data: { suspended: true } });
      await visit(token).expect(404);
      await prisma.user.update({ where, data: { suspended: false } });
      await visit(token).expect(200);
      await prisma.pageShare.update({
        where: { token },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      await visit(token).expect(404);
      await alice.delete(url).expect(204);
    });

    it('refuses what is not a page or too large, and counts it as storage', async () => {
      await share(alice, 7, gz([1])).expect(400);
      await share(alice, 7, Buffer.from('no gzip')).expect(400);
      await share(alice, -1).expect(400);
      await share(alice, 7, randomBytes(3 * 1024 ** 2 + 1)).expect(413);
      const noise = { text: randomBytes(300_000).toString('hex') };
      const pages = async () =>
        (await alice.get('/api/storage')).body.parts.pages as number;
      const before = await pages();
      await share(alice, 7, gz(noise)).expect(200);
      expect((await pages()) - before).toBeGreaterThan(300_000);
      await alice.delete(url).expect(204);
      expect(await pages()).toBe(before);
    });
  });

  describe('ownership', () => {
    it('hides one account from another on every resource', async () => {
      const widget = await alice
        .post('/api/widgets')
        .send({ pageId, title: 'W', configuration: { a: 1 } })
        .expect(201);
      const story = await alice
        .post(`/api/workspaces/${workspaceId}/stories`)
        .send({ title: 'S', author: 'A', pages: [] })
        .expect(201);
      const sourceId = await createSource(alice);
      await upload(alice, sourceId, gz(rows)).expect(200);

      await mallory.get(`/api/workspaces/${workspaceId}`).expect(404);
      await mallory
        .patch(`/api/workspaces/${workspaceId}`)
        .send({ name: 'mine' })
        .expect(404);
      await mallory.delete(`/api/workspaces/${workspaceId}`).expect(404);
      await mallory
        .patch(`/api/pages/${pageId}`)
        .send({ name: 'mine' })
        .expect(404);
      await mallory.delete(`/api/pages/${pageId}`).expect(404);
      await mallory
        .post('/api/pages')
        .send({ id: randomUUID(), workspaceId, name: 'x' })
        .expect(404);
      await mallory
        .post('/api/widgets')
        .send({ pageId, title: 'x' })
        .expect(404);
      await mallory
        .patch(`/api/widgets/${widget.body.id}`)
        .send({ title: 'mine' })
        .expect(404);
      await mallory.delete(`/api/widgets/${widget.body.id}`).expect(404);
      await mallory
        .put(`/api/stories/${story.body.id}`)
        .send({ title: 'mine' })
        .expect(404);
      await mallory.delete(`/api/stories/${story.body.id}`).expect(404);
      await mallory.get(`/api/data-sources/${sourceId}/data`).expect(404);
      await upload(mallory, sourceId, gz(rows)).expect(404);
      await mallory.delete(`/api/data-sources/${sourceId}`).expect(404);
      expect(
        (await mallory.get(`/api/data-sources?workspaceId=${workspaceId}`))
          .body,
      ).toEqual([]);
      expect((await mallory.get('/api/data-sources')).body).toEqual([]);
      expect(
        (await mallory.get(`/api/workspaces/${workspaceId}/stories`)).body,
      ).toEqual([]);
    });

    it('does not let a page be moved into another workspace', async () => {
      const other = randomUUID();
      await mallory
        .post('/api/workspaces')
        .send({ id: other, name: 'M' })
        .expect(201);
      const res = await alice
        .patch(`/api/pages/${pageId}`)
        .send({ name: 'P', workspaceId: other })
        .expect(200);
      expect(res.body).toMatchObject({ workspaceId, name: 'P' });
    });
  });

  describe('datasets', () => {
    it('stores compressed rows apart from metadata and returns them intact', async () => {
      const id = await createSource(alice);
      expect(
        (await alice.get(`/api/data-sources/${id}/data`).expect(200)).body,
      ).toEqual([]);
      const saved = await upload(alice, id, gz(rows)).expect(200);
      expect(saved.body).toMatchObject({
        rowCount: 2,
        fields: { dimensions: [] },
      });

      const res = await alice.get(`/api/data-sources/${id}/data`).expect(200);
      expect(res.headers['content-encoding']).toBe('gzip');
      expect(res.body).toEqual(rows);
      await alice
        .get(`/api/data-sources/${id}/data`)
        .set('If-None-Match', res.headers.etag)
        .expect(304);

      const list = await alice
        .get(`/api/data-sources?workspaceId=${workspaceId}`)
        .expect(200);
      expect(JSON.stringify(list.body)).not.toContain('North');
      const stored = await prisma.dataSourceContent.findUniqueOrThrow({
        where: { dataSourceId: id },
      });
      expect(JSON.parse(gunzipSync(stored.bytes).toString())).toEqual(rows);
    });

    it('turns uploads away while too many wait in memory', async () => {
      const server = createServer(
        app.getHttpAdapter().getInstance() as RequestListener,
      ).listen(0);
      const { port } = server.address() as AddressInfo;
      const put = (length: number) =>
        httpRequest({
          port,
          method: 'PUT',
          path: '/api/data-sources/x/data?rows=1',
          headers: {
            'content-type': 'application/gzip',
            'content-length': length,
          },
        }).on('error', () => undefined);
      const answer = async (length: number) => {
        const req = put(length);
        const response = once(req, 'response');
        req.end(Buffer.alloc(length));
        return ((await response) as [IncomingMessage])[0].statusCode;
      };
      // Four that announce 10 MB and never finish
      const slow = Array.from({ length: 4 }, () => put(10 * 1024 * 1024));
      slow.forEach((req) => req.flushHeaders());
      await new Promise((done) => setTimeout(done, 100));
      expect(await answer(100)).toBe(503);
      slow[0].destroy();
      await new Promise((done) => setTimeout(done, 100));
      expect(await answer(100)).toBe(401); // read, and only then asked to sign in
      slow.forEach((req) => req.destroy());
      server.close();
    });

    describe('in pieces', () => {
      const pieceBytes = 1000;
      const makeRows = (size: number) => [
        { text: randomBytes(size).toString('base64') },
      ];
      const stored = async (id: string) => {
        const { bytes, byteSize } =
          await prisma.dataSourceContent.findUniqueOrThrow({
            where: { dataSourceId: id },
          });
        expect(byteSize).toBe(bytes.length);
        return Buffer.from(bytes);
      };
      let service: DataSourcesService;
      let normal: number;
      let id: string;
      beforeEach(async () => {
        service = app.get(DataSourcesService);
        normal = service.pieceBytes;
        service.pieceBytes = pieceBytes;
        id = await createSource(alice);
      });
      afterEach(async () => {
        service.pieceBytes = normal;
        await alice.delete(`/api/data-sources/${id}`).expect(204);
      });

      it('returns the same bytes, and a smaller dataset leaves nothing behind', async () => {
        for (const size of [20_000, 5_000]) {
          const value = makeRows(size);
          const body = gz(value);
          await upload(alice, id, body).expect(200);
          expect((await stored(id)).equals(body)).toBe(true);
          expect((await service.getContent(id)).bytes.equals(body)).toBe(true);
          const res = await alice.get(`/api/data-sources/${id}/data`);
          expect(res.body).toEqual(value);
        }
        service.pieceBytes = (await stored(id)).length; // ends exactly on a piece
        expect(
          (await service.getContent(id)).bytes.equals(await stored(id)),
        ).toBe(true);
      });

      it('keeps the old data when a save fails midway, and saves again after', async () => {
        const old = gz(makeRows(3_000));
        const next = gz(makeRows(5_000));
        await upload(alice, id, old).expect(200);

        const begin = prisma.$transaction.bind(prisma) as (
          work: (tx: object) => Promise<unknown>,
          options?: object,
        ) => Promise<unknown>;
        // Each round breaks a later call, up to the one that puts the pieces together
        for (const failAt of [1, 3, Math.ceil(next.length / pieceBytes) + 2]) {
          let calls = 0;
          const spy = jest.spyOn(prisma, '$transaction').mockImplementation(((
            work: (tx: object) => Promise<unknown>,
            options?: object,
          ) =>
            begin(
              (tx) =>
                work(
                  new Proxy(tx, {
                    get: (target, key) => {
                      if (key === '$executeRaw' && ++calls === failAt)
                        throw new Error('connection lost');
                      return Reflect.get(target, key) as unknown;
                    },
                  }),
                ),
              options,
            )) as never);
          await upload(alice, id, next).expect(500);
          spy.mockRestore();
          expect((await stored(id)).equals(old)).toBe(true);
        }
        await upload(alice, id, next).expect(200);
        expect((await stored(id)).equals(next)).toBe(true);
      });

      it('never mixes old and new bytes when a save lands during a download', async () => {
        const versions = [gz(makeRows(20_000)), gz(makeRows(20_000))];
        await upload(alice, id, versions[0]).expect(200);
        for (let round = 1; round <= 6; round++) {
          let saving = true;
          const save = upload(alice, id, versions[round % 2])
            .expect(200)
            .then(() => (saving = false));
          while (saving) {
            const { bytes } = await service.getContent(id);
            expect(versions.some((v) => v.equals(bytes))).toBe(true);
          }
          await save;
        }
      });
    });

    it('rejects bad uploads', async () => {
      const id = await createSource(alice);
      await upload(alice, id, Buffer.from('not gzip')).expect(400);
      await upload(alice, id, gz({ not: 'an array' })).expect(400);
      await upload(
        alice,
        id,
        gzipSync(Buffer.alloc(3 * 1024 * 1024, 32)),
      ).expect(413); // gzip bomb
      await alice
        .put(`/api/data-sources/${id}/data?rows=1`)
        .send(rows)
        .expect(400); // plain JSON
    });

    it('enforces the storage limit per account', async () => {
      const noise = () => {
        const text = Array.from(
          { length: 700_000 },
          () => Math.random().toString(36)[2] ?? 'x',
        ).join('');
        return gz([{ text }]);
      };
      const [a, b] = [await createSource(alice), await createSource(alice)];
      const first = noise();
      await upload(alice, a, first).expect(200);
      await upload(alice, a, first).expect(200); // replacing does not count twice
      const c = await createSource(alice);
      await upload(alice, b, noise());
      await upload(alice, c, noise()).expect(413);
    });

    it('saves transformations in order and replaces them', async () => {
      const id = await createSource(alice);
      await alice
        .patch(`/api/data-sources/${id}`)
        .send({
          transformations: [{ type: 'A', payload: { x: 1 } }, { type: 'B' }],
        })
        .expect(200);
      const res = await alice
        .patch(`/api/data-sources/${id}`)
        .send({ transformations: [{ type: 'B' }, { type: 'C' }] })
        .expect(200);
      expect(
        res.body.transformations.map((t: { type: string }) => t.type),
      ).toEqual(['B', 'C']);
      await alice.delete(`/api/data-sources/${id}`).expect(204);
    });
  });

  describe('storage limit', () => {
    const LIMIT = 1024 * 1024;
    // Random, so the database cannot compress it. One character is one byte.
    const noise = (bytes: number) =>
      randomBytes(Math.ceil(bytes * 0.75))
        .toString('base64')
        .slice(0, bytes);
    const kb = (n: number) => n * 1024;
    let bob: Agent;
    let ws: string;

    beforeEach(async () => {
      bob = await signUp(`bob${randomUUID()}`);
      ws = randomUUID();
      await bob.post('/api/workspaces').send({ id: ws, name: 'W' }).expect(201);
    });
    afterEach(() => bob.delete('/api/auth/account').expect(200));

    const newSource = async () =>
      (
        await bob
          .post('/api/data-sources')
          .send({ workspaceId: ws, name: 'd', type: 'file', fields: {} })
          .expect(201)
      ).body.id as string;
    const newStory = (bytes: number) =>
      bob
        .post(`/api/workspaces/${ws}/stories`)
        .send({ title: 'S', pages: [{ annotation: noise(bytes) }] });
    const newPage = async () => {
      const id = randomUUID();
      await bob
        .post('/api/pages')
        .send({ id, workspaceId: ws, name: 'P' })
        .expect(201);
      return id;
    };
    const statuses = async (requests: PromiseLike<{ status: number }>[]) =>
      (await Promise.all(requests)).map((r) => r.status);

    it('holds when many uploads arrive at once', async () => {
      const ids = await Promise.all(Array.from({ length: 8 }, newSource));
      const body = gz([{ text: noise(kb(300)) }]);
      const answers = await statuses(ids.map((id) => upload(bob, id, body)));
      const { _sum } = await prisma.dataSourceContent.aggregate({
        where: { dataSourceId: { in: ids } },
        _sum: { byteSize: true },
      });
      expect(_sum.byteSize).toBeLessThanOrEqual(LIMIT);
      expect(new Set(answers)).toEqual(new Set([200, 413]));
    });

    it('counts everything an account stores, and nothing of a refused write', async () => {
      const page = await newPage();
      const source = await newSource();
      const big = { text: noise(kb(400)) };
      await newStory(kb(700)).expect(201);

      const writes = [
        newStory(kb(400)),
        bob.post('/api/pages').send({
          id: randomUUID(),
          workspaceId: ws,
          name: 'P',
          configuration: big,
        }),
        bob.patch(`/api/pages/${page}`).send({ layouts: big }),
        bob
          .post('/api/widgets')
          .send({ pageId: page, title: 'W', configuration: big }),
        bob.patch(`/api/workspaces/${ws}`).send({ settings: big }),
        bob.post('/api/data-sources').send({
          workspaceId: ws,
          name: 'd',
          type: 'file',
          fields: big,
        }),
        bob.patch(`/api/data-sources/${source}`).send({ fields: big }),
        bob
          .patch(`/api/data-sources/${source}`)
          .send({ transformations: [{ type: 'A', payload: big }] }),
        bob.put('/api/ai/config').send(big),
        upload(bob, source, gz([{ text: noise(kb(500)) }])),
      ];
      expect(await statuses(writes)).toEqual(writes.map(() => 413));

      const { body } = await bob.get(`/api/workspaces/${ws}`).expect(200);
      expect(body.settings).toEqual({});
      expect(body.pages).toHaveLength(1);
      expect(body.pages[0]).toMatchObject({ layouts: {}, widgets: [] });
      const message = (await newStory(kb(400)).expect(413)).body.message;
      expect(message).toMatch(/exceed your 1 MB storage limit/);
    });

    it('says what fills the account, and only to its owner', async () => {
      const usage = async (who: Agent) =>
        (await who.get('/api/storage').expect(200)).body as {
          limit: number;
          parts: Record<string, number>;
        };
      const [before, others] = [await usage(bob), await usage(mallory)];
      expect(before).toMatchObject({ limit: LIMIT, parts: { data: 0 } });
      const body = gz([{ text: noise(kb(300)) }]);
      await upload(bob, await newSource(), body).expect(200);
      await newStory(kb(50)).expect(201);
      const { parts } = await usage(bob);
      expect(parts.data).toBeGreaterThanOrEqual(body.length);
      expect(parts.data).toBeLessThan(body.length + kb(5));
      expect(parts.stories).toBeGreaterThan(kb(45));
      expect(parts.pages).toBe(0);
      expect(await usage(mallory)).toEqual(others);
      await request(app.getHttpServer()).get('/api/storage').expect(401);
    });

    it('counts many small rows too', async () => {
      const source = await newSource();
      await bob
        .patch(`/api/data-sources/${source}`)
        .send({
          transformations: Array.from({ length: 2000 }, () => ({ type: 'A' })),
        })
        .expect(413);
    });

    it('lets an account over the limit rename, shrink and delete', async () => {
      const page = await newPage();
      const source = await newSource();
      const stories = [
        (await newStory(kb(400)).expect(201)).body.id,
        (await newStory(kb(400)).expect(201)).body.id,
      ];
      const widget = (
        await bob
          .post('/api/widgets')
          .send({ pageId: page, title: 'W', configuration: { a: 1 } })
          .expect(201)
      ).body.id;
      // As left behind by the time before this limit
      await prisma.page.update({
        where: { id: page },
        data: { layouts: { text: noise(kb(3000)) } },
      });

      await newStory(10).expect(413);
      const name = 'A longer name than before';
      await bob.patch(`/api/pages/${page}`).send({ name }).expect(200);
      await bob
        .patch(`/api/widgets/${widget}`)
        .send({ title: name })
        .expect(200);
      await bob.patch(`/api/workspaces/${ws}`).send({ name }).expect(200);
      await bob.patch(`/api/data-sources/${source}`).send({ name }).expect(200);
      await bob
        .put(`/api/stories/${stories[0]}`)
        .send({ title: name, pages: [{ annotation: noise(kb(300)) }] })
        .expect(200);
      await bob.delete(`/api/stories/${stories[1]}`).expect(204);
      await bob.delete(`/api/widgets/${widget}`).expect(204);
      await bob.patch(`/api/pages/${page}`).send({ layouts: {} }).expect(200);
      await newStory(10).expect(201);
    });

    it('still saves a small change when the account is just full', async () => {
      const page = await newPage();
      await newStory(LIMIT - kb(5)).expect(201);
      await prisma.page.update({
        where: { id: page },
        data: { layouts: { text: noise(kb(4)) } },
      });
      await bob
        .patch(`/api/pages/${page}`)
        .send({ globalFilters: [{ name: 'Region', values: ['North'] }] })
        .expect(200);
    });

    it('does not let one account use up the space of another', async () => {
      await newStory(kb(900)).expect(201);
      const carol = await signUp(`carol${randomUUID()}`);
      const id = randomUUID();
      await carol
        .post('/api/workspaces')
        .send({ id, name: 'W', settings: {} })
        .expect(201);
      await carol
        .patch(`/api/workspaces/${id}`)
        .send({ settings: { text: noise(kb(900)) } })
        .expect(200);
      await carol.delete('/api/auth/account').expect(200);
    });

    it('saves 30 widgets sent at the same moment', async () => {
      const pageId = await newPage();
      const answers = await statuses(
        Array.from({ length: 30 }, (_, i) =>
          bob.post('/api/widgets').send({ pageId, title: `W${i}` }),
        ),
      );
      expect(answers).toEqual(answers.map(() => 201));
      expect(await prisma.widget.count({ where: { pageId } })).toBe(30);
    });
  });

  describe('connected addresses', () => {
    const fetchMock = jest.mocked(safeFetch);
    const apiKey = 'live-key-5678';
    const details = {
      type: 'rest_api',
      baseUrl: 'https://api.example.com/orders',
      authMethod: 'api_key',
      apiHeader: 'X-Api-Key',
      apiKey,
    };
    const answer = (body: string, status = 200) =>
      fetchMock.mockResolvedValueOnce({ status, body: Buffer.from(body) });
    const connect = async (connectionDetails: object = details) => {
      const res = await alice
        .post('/api/data-sources')
        .send({
          workspaceId,
          name: 'Orders',
          type: 'api',
          fields: { dimensions: [], measures: [] },
          connectionDetails,
        })
        .expect(201);
      expect(res.text).not.toContain(apiKey);
      return res.body as { id: string; connectionDetails: typeof details };
    };
    const storedKey = async (id: string) =>
      (
        (await prisma.dataSource.findUniqueOrThrow({ where: { id } }))
          .connectionDetails as { apiKey?: string }
      ).apiKey;
    const storePlain = (id: string) =>
      prisma.dataSource.update({
        where: { id },
        data: { connectionDetails: details },
      });
    beforeEach(() => fetchMock.mockClear());

    it('encrypts the key and never shows it in an answer', async () => {
      const { id, connectionDetails } = await connect();
      expect(connectionDetails).toEqual({ ...details, apiKey: '••••5678' });
      expect(await storedKey(id)).toMatch(/^enc:v1:/);

      answer('[{"a":1}]');
      const answers = [
        await alice.get(`/api/data-sources/${id}`).expect(200),
        await alice
          .get(`/api/data-sources?workspaceId=${workspaceId}`)
          .expect(200),
        await alice
          .patch(`/api/data-sources/${id}`)
          .send({ name: 'Renamed' })
          .expect(200),
        await upload(alice, id, gz(rows)).expect(200),
        await alice.get('/api/workspaces').expect(200),
        await alice.get(`/api/workspaces/${workspaceId}`).expect(200),
        await alice.post(`/api/data-sources/${id}/refresh`).expect(200),
      ];
      for (const { text } of answers) {
        expect(text).not.toContain(apiKey);
        expect(text).not.toContain('enc:v1:');
      }
    });

    it('masks a short key whole', async () => {
      const { connectionDetails } = await connect({
        ...details,
        apiKey: '1234567',
      });
      expect(connectionDetails.apiKey).toBe('••••');
    });

    it('refreshes with what is stored and nothing from the request', async () => {
      const { id } = await connect();
      answer('[{"a":1}]');
      const res = await alice
        .post(`/api/data-sources/${id}/refresh`)
        .send({
          url: 'https://evil.example',
          baseUrl: 'https://evil.example',
          headers: { 'X-Other': '1' },
        })
        .expect(200);
      expect(res.body).toEqual([{ a: 1 }]);
      expect(res.headers['content-type']).toMatch(/^application\/json/);
      expect(fetchMock.mock.calls).toEqual([
        [{ url: details.baseUrl, headers: { 'X-Api-Key': apiKey } }],
      ]);

      const bearer = await connect({ ...details, authMethod: 'bearer' });
      answer('[]');
      await alice.post(`/api/data-sources/${bearer.id}/refresh`).expect(200);
      expect(fetchMock.mock.lastCall?.[0].headers).toEqual({
        Authorization: `Bearer ${apiKey}`,
      });

      expect(res.headers['x-next-page']).toBeUndefined();
      fetchMock.mockResolvedValueOnce({
        status: 200,
        body: Buffer.from('[{"a":1}]'),
        nextPage: 'https://api.example.com/orders?page=2',
      });
      const page = await alice.post(`/api/data-sources/${id}/refresh`);
      expect(page.headers['x-next-page']).toBe(
        'https://api.example.com/orders?page=2',
      );

      answer('no', 403);
      const failed = await alice
        .post(`/api/data-sources/${id}/refresh`)
        .expect(502);
      expect(failed.body.message).toBe('The API responded with status 403.');
    });

    it('fetches another page with the key, but only on the same site', async () => {
      const { id } = await connect();
      const refresh = (page: unknown, who = alice) =>
        who.post(`/api/data-sources/${id}/refresh`).send({ page });
      answer('[{"a":2}]');
      await refresh('https://api.example.com/orders?page=2').expect(200);
      expect(fetchMock.mock.calls).toEqual([
        [
          {
            url: 'https://api.example.com/orders?page=2',
            headers: { 'X-Api-Key': apiKey },
          },
        ],
      ]);
      for (const page of [
        'https://evil.example/orders',
        'https://api.example.com.evil.example/',
        'https://api.example.com@evil.example/',
        'https://api.example.com:8443/orders',
        'http://api.example.com/orders',
        'orders?page=2',
        '',
        null,
        { url: details.baseUrl },
      ])
        await refresh(page).expect(400);
      await refresh('https://api.example.com/orders?page=2', mallory).expect(
        404,
      );
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('saves how often to refresh and keeps the key', async () => {
      const { id } = await connect({ ...details, firstPageOnly: true });
      const before = await storedKey(id);
      const save = (refreshMinutes: number, who = alice) =>
        who.patch(`/api/data-sources/${id}`).send({ refreshMinutes });
      const res = await save(60).expect(200);
      expect(res.body.connectionDetails).toEqual({
        ...details,
        apiKey: '••••5678',
        firstPageOnly: true,
        refreshMinutes: 60,
      });
      expect(await storedKey(id)).toBe(before);
      await save(1).expect(400);
      await save(15, mallory).expect(404);
    });

    it('refuses a second user, a missing session and internal addresses', async () => {
      const { id } = await connect();
      await mallory.post(`/api/data-sources/${id}/refresh`).expect(404);
      await request(app.getHttpServer())
        .post(`/api/data-sources/${id}/refresh`)
        .expect(401);
      expect(fetchMock).not.toHaveBeenCalled();

      const internal = await connect({
        ...details,
        baseUrl: 'http://169.254.169.254/latest/meta-data',
      });
      const res = await alice
        .post(`/api/data-sources/${internal.id}/refresh`)
        .expect(502);
      expect(res.body.message).toContain('This address is not allowed.');
    });

    it('keeps a key saved as plain text working, masks it and encrypts it', async () => {
      const { id } = await connect();
      await storePlain(id);
      const read = await alice.get(`/api/data-sources/${id}`).expect(200);
      expect(read.body.connectionDetails.apiKey).toBe('••••5678');

      answer('[]');
      await alice.post(`/api/data-sources/${id}/refresh`).expect(200);
      expect(fetchMock.mock.lastCall?.[0].headers).toEqual({
        'X-Api-Key': apiKey,
      });
      expect(await storedKey(id)).toMatch(/^enc:v1:/);

      await storePlain(id);
      await alice
        .patch(`/api/data-sources/${id}`)
        .send({ name: 'Orders' })
        .expect(200);
      expect(await storedKey(id)).toMatch(/^enc:v1:/);
      answer('[]');
      await alice.post(`/api/data-sources/${id}/refresh`).expect(200);
      expect(fetchMock.mock.lastCall?.[0].headers).toEqual({
        'X-Api-Key': apiKey,
      });
    });

    it('does not store a mask, and does not let one replace the key', async () => {
      const { id, connectionDetails } = await connect();
      const before = await storedKey(id);
      await alice
        .patch(`/api/data-sources/${id}`)
        .send({ connectionDetails })
        .expect(200);
      expect(await storedKey(id)).toBe(before);

      const copy = await connect(connectionDetails);
      expect(await storedKey(copy.id)).toBeUndefined();
      const res = await alice
        .post(`/api/data-sources/${copy.id}/refresh`)
        .expect(400);
      expect(res.body.message).toMatch(/enter the key/);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('asks for the key again when it can no longer be read', async () => {
      const { id } = await connect();
      const secret = process.env.ENCRYPTION_KEY;
      process.env.ENCRYPTION_KEY = 'another secret than before';
      try {
        const read = await alice.get(`/api/data-sources/${id}`).expect(200);
        expect(read.body.connectionDetails.apiKey).toBe('••••');
        await alice
          .patch(`/api/data-sources/${id}`)
          .send({ name: 'Still works' })
          .expect(200);
        const res = await alice
          .post(`/api/data-sources/${id}/refresh`)
          .expect(400);
        expect(res.body.message).toMatch(/enter the key/);
        expect(fetchMock).not.toHaveBeenCalled();
      } finally {
        if (secret === undefined) delete process.env.ENCRYPTION_KEY;
        else process.env.ENCRYPTION_KEY = secret;
      }
    });

    it('refuses a key that is not text', () =>
      alice
        .post('/api/data-sources')
        .send({
          workspaceId,
          name: 'Orders',
          type: 'api',
          fields: {},
          connectionDetails: { ...details, apiKey: { a: 1 } },
        })
        .expect(400));
  });

  describe('AI', () => {
    const generate = (agent: Agent) =>
      agent.post('/api/ai/generate').send({
        provider: 'openai',
        model: 'gpt-x',
        messages: [{ role: 'user', content: 'hi' }],
      });
    let fetchMock: jest.SpyInstance;
    beforeEach(() => {
      fetchMock = jest.spyOn(global, 'fetch').mockImplementation(() =>
        Promise.resolve(
          Response.json({
            choices: [{ message: { content: 'hello' } }],
            usage: { prompt_tokens: 3, completion_tokens: 1 },
          }),
        ),
      );
    });
    afterEach(() => fetchMock.mockRestore());
    const sentKey = () =>
      (fetchMock.mock.calls.at(-1)[1] as { headers: Record<string, string> })
        .headers.authorization;

    it('encrypts keys, returns them masked, and keeps them when the mask is sent back', async () => {
      const config = {
        activeProvider: 'openai',
        activeModelId: 'gpt-x',
        providers: {
          openai: { enabled: true, apiKey: 'sk-secret-9876', models: [] },
        },
      };
      const saved = await mallory
        .put('/api/ai/config')
        .send(config)
        .expect(200);
      expect(saved.body.providers.openai.apiKey).toBe('••••9876');
      await mallory.put('/api/ai/config').send(saved.body).expect(200);
      const user = await prisma.user.findFirstOrThrow({
        where: { name: 'mallory' },
      });
      expect(JSON.stringify(user.aiConfig)).not.toContain('secret');
      expect((await generate(mallory).expect(200)).body).toEqual({
        text: 'hello',
      });
      expect(sentKey()).toBe('Bearer sk-secret-9876');
    });

    it('says which providers the site pays for, without storing or showing keys', async () => {
      const before = (await mallory.get('/api/ai/config').expect(200)).body;
      expect(before.sharedProviders).toEqual([]);

      const row = await prisma.provider.create({
        data: {
          name: 'Site',
          type: 'anthropic',
          apiKeyMasked: 'encrypted-site-key',
          baseUrl: '',
          config: { models: ['claude'] },
        },
      });
      // Neither of these can answer a request
      await prisma.provider.createMany({
        data: [
          { name: 'No models', config: { models: [] } },
          { name: 'Off', config: { models: ['cheap'] }, enabled: false },
        ].map((other) => ({
          ...other,
          type: 'openai',
          apiKeyMasked: 'encrypted-site-key',
          baseUrl: '',
        })),
      });
      process.env.GEMINI_API_KEY = 'env-site-key';
      try {
        const saved = await mallory
          .put('/api/ai/config')
          .send({ ...before, sharedProviders: ['openai'] })
          .expect(200);
        expect(saved.body.sharedProviders.sort()).toEqual([
          'anthropic',
          'gemini',
        ]);
        expect(JSON.stringify(saved.body)).not.toContain('site-key');
        const user = await prisma.user.findFirstOrThrow({
          where: { name: 'mallory' },
        });
        expect(user.aiConfig).not.toHaveProperty('sharedProviders');
        const refused = await generate(alice).expect(400);
        expect(refused.body.message).toMatch(/No AI key/);
        expect(fetchMock).not.toHaveBeenCalled();
      } finally {
        process.env.GEMINI_API_KEY = '';
        await prisma.provider.deleteMany({
          where: {
            OR: [{ id: row.id }, { name: { in: ['No models', 'Off'] } }],
          },
        });
      }
    });

    it('explains a missing key', async () => {
      const res = await generate(alice).expect(400);
      expect(res.body.message).toMatch(/No AI key/);
    });

    it('limits shared keys per day and to the listed models, but not own keys', async () => {
      await prisma.user.updateMany({
        where: { name: 'eve' },
        data: { role: 'ADMIN' },
      });
      const admin = request.agent(app.getHttpServer());
      await admin
        .post('/api/auth/login')
        .send({ email: 'eve@example.com', password: 'correct horse' })
        .expect(200);
      const created = await admin
        .post('/api/admin/providers')
        .send({
          name: 'Shared',
          type: 'openai',
          apiKey: 'sk-shared-1111',
          models: ['cheap'],
        })
        .expect(201);
      expect(JSON.stringify(created.body)).not.toContain('sk-shared');
      const audit = await admin.get('/api/admin/audit').expect(200);
      expect(JSON.stringify(audit.body)).not.toContain('sk-shared');

      await generate(alice).expect(200);
      expect(
        JSON.parse(fetchMock.mock.calls.at(-1)[1].body as string).model,
      ).toBe('cheap');
      await generate(alice).expect(200);
      await generate(alice).expect(429);
      await generate(mallory).expect(200);
      await generate(mallory).expect(200);
      expect(sentKey()).toBe('Bearer sk-secret-9876');

      const usage = await admin.get('/api/admin/usage?period=week').expect(200);
      expect(usage.body).toHaveLength(8);
      expect(usage.body.at(-1).tokens).toBeGreaterThan(0);
      expect(
        (await admin.get('/api/admin/overview').expect(200)).body.totalUsers,
      ).toBe(3);
    });

    const aliceUsage = () =>
      prisma.tokenUsage.findMany({ where: { user: { name: 'alice' } } });
    const forgetAliceUsage = () =>
      prisma.tokenUsage.deleteMany({ where: { user: { name: 'alice' } } });

    it('holds the daily limit when requests arrive at once', async () => {
      await forgetAliceUsage();
      const statuses = await Promise.all(
        Array.from({ length: 10 }, async () => (await generate(alice)).status),
      );
      expect(statuses.sort()).toEqual([200, 200, ...Array(8).fill(429)]);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      const rows = await aliceUsage();
      expect(rows.map((r) => [r.tokensIn, r.tokensOut])).toEqual([
        [3, 1],
        [3, 1],
      ]);
    });

    it('counts a failed call, and keeps the answer when usage cannot be saved', async () => {
      await forgetAliceUsage();
      fetchMock.mockResolvedValueOnce(
        Response.json({ error: { message: 'boom' } }, { status: 500 }),
      );
      expect((await generate(alice).expect(502)).body.message).toMatch(/boom/);
      expect(await aliceUsage()).toMatchObject([{ tokensIn: 0, tokensOut: 0 }]);

      const update = jest
        .spyOn(prisma.tokenUsage, 'update')
        .mockRejectedValueOnce(new Error('database gone'));
      expect((await generate(alice).expect(200)).body).toEqual({
        text: 'hello',
      });
      expect(update).toHaveBeenCalled();
      update.mockRestore();
      await generate(alice).expect(429);
    });

    const withOtherSecret = async (run: () => Promise<void>) => {
      const secret = process.env.ENCRYPTION_KEY;
      process.env.ENCRYPTION_KEY = 'another secret than before';
      try {
        await run();
      } finally {
        if (secret === undefined) delete process.env.ENCRYPTION_KEY;
        else process.env.ENCRYPTION_KEY = secret;
      }
    };
    const ownKey = (apiKey: string) => ({
      providers: { openai: { enabled: true, apiKey, models: [] } },
    });

    it('asks for an own key again when it can no longer be read', async () => {
      const nina = await signUp('nina');
      await nina
        .put('/api/ai/config')
        .send(ownKey('sk-old-key-1111'))
        .expect(200);
      const stored = async () =>
        (await prisma.user.findFirstOrThrow({ where: { name: 'nina' } }))
          .aiConfig;
      const before = await stored();

      await withOtherSecret(async () => {
        const read = await nina.get('/api/ai/config').expect(200);
        expect(read.body.providers.openai.apiKey).toBe('••••');
        // The shared key from the test above must not be used instead
        for (const res of [
          await generate(nina).expect(400),
          await nina
            .post('/api/ai/models')
            .send({ provider: 'openai', apiKey: '••••' })
            .expect(400),
        ]) {
          expect(res.body.message).toMatch(/no longer be read.*Settings/);
        }
        expect(fetchMock).not.toHaveBeenCalled();

        await nina.put('/api/ai/config').send(read.body).expect(200);
        expect(await stored()).toEqual(before);

        const saved = await nina
          .put('/api/ai/config')
          .send(ownKey('sk-new-key-2222'))
          .expect(200);
        expect(saved.body.providers.openai.apiKey).toBe('••••2222');
        await generate(nina).expect(200);
        expect(sentKey()).toBe('Bearer sk-new-key-2222');
      });
    });

    it('skips a shared key that can no longer be read and lets an admin remove it', async () => {
      const omar = await signUp('omar');
      const admin = request.agent(app.getHttpServer());
      await admin
        .post('/api/auth/login')
        .send({ email: 'eve@example.com', password: 'correct horse' })
        .expect(200);
      const add = async (name: string, apiKey: string) =>
        (
          await admin
            .post('/api/admin/providers')
            .send({ name, type: 'openai', apiKey, models: ['cheap'] })
            .expect(201)
        ).body.id as number;
      const old = await add('Old', 'sk-old-shared-3333');
      await prisma.provider.update({
        where: { id: old },
        data: { priority: 10 },
      });
      await prisma.provider.deleteMany({ where: { id: { not: old } } });

      await withOtherSecret(async () => {
        const config = await omar.get('/api/ai/config').expect(200);
        expect(config.body.sharedProviders).toEqual([]);
        const refused = await generate(omar).expect(400);
        expect(refused.body.message).toMatch(/No AI key/);

        const fresh = await add('Fresh', 'sk-new-shared-4444');
        await generate(omar).expect(200);
        expect(sentKey()).toBe('Bearer sk-new-shared-4444');

        const list = await admin.get('/api/admin/providers').expect(200);
        expect(list.body).toMatchObject([
          { id: old, apiKeyMasked: '••••', keyUnreadable: true },
          { id: fresh, apiKeyMasked: '••••4444', keyUnreadable: false },
        ]);
        await admin
          .post(`/api/admin/providers/${old}/toggle`)
          .send({ enabled: false })
          .expect(200);
        await admin.post(`/api/admin/providers/${old}/delete`).expect(200);
        await admin.post(`/api/admin/providers/${fresh}/delete`).expect(200);
      });
    });

    it('never passes a cut-off or empty answer off as a whole one', async () => {
      const key = { apiKey: 'sk-secret-9876' };
      await mallory
        .put('/api/ai/config')
        .send({ providers: { gemini: key, openai: key, anthropic: key } })
        .expect(200);
      const user = await prisma.user.findFirstOrThrow({
        where: { name: 'mallory' },
      });
      // What each provider sends back, stopped by the length limit or not
      const replies: Record<string, (text: string, cut: boolean) => Response> =
        {
          gemini: (text, cut) =>
            new Response(
              `data: ${JSON.stringify({
                candidates: [
                  {
                    content: { role: 'model', parts: text ? [{ text }] : [] },
                    finishReason: cut ? 'MAX_TOKENS' : 'STOP',
                  },
                ],
                usageMetadata: {
                  promptTokenCount: 3,
                  candidatesTokenCount: 1,
                },
              })}\n\n`,
              { headers: { 'content-type': 'text/event-stream' } },
            ),
          openai: (content, cut) =>
            Response.json({
              choices: [
                {
                  message: { content },
                  finish_reason: cut ? 'length' : 'stop',
                },
              ],
              usage: { prompt_tokens: 3, completion_tokens: 1 },
            }),
          anthropic: (text, cut) =>
            Response.json({
              content: text ? [{ type: 'text', text }] : [],
              stop_reason: cut ? 'max_tokens' : 'end_turn',
              usage: { input_tokens: 3, output_tokens: 1 },
            }),
        };
      const messages = [{ role: 'user', content: 'hi' }];
      for (const [provider, reply] of Object.entries(replies)) {
        const answer = (text: string, cut: boolean) =>
          fetchMock.mockImplementation(() => Promise.resolve(reply(text, cut)));
        const body = { provider, model: 'cut-test', messages };
        const send = (path: string, extra?: object) =>
          mallory
            .post(`/api/ai/${path}`)
            // An address of its own, so this does not use up the rate limit of the other tests
            .set('X-Forwarded-For', '198.51.100.7')
            .send({ ...body, ...extra });

        answer('half', true);
        const streamed = await send('generate/stream').expect(200);
        expect(streamed.text).toContain('data: {"text":"half"}');
        expect(streamed.text).toMatch(/data: \{"error":"[^"]*cut off/);
        const json = await send('generate', { json: true }).expect(502);
        expect(json.body.message).toMatch(/cut off because it was too long/);
        expect(JSON.stringify(json.body)).not.toContain('half');

        answer('', true);
        const empty = await send('generate/stream').expect(502);
        expect(empty.body.message).toMatch(/no text/);
        answer('', false);
        await send('generate').expect(502);

        answer('whole', false);
        expect((await send('generate').expect(200)).body).toEqual({
          text: 'whole',
        });
        const done = await send('generate/stream').expect(200);
        expect(done.text).toBe('data: {"text":"whole"}\n\n');
      }
      // Every call is billed, however it ended
      const billed = await prisma.tokenUsage.findMany({
        where: { userId: user.id, model: 'cut-test' },
      });
      expect(billed.map((u) => [u.tokensIn, u.tokensOut])).toEqual(
        Array(18).fill([3, 1]),
      );

      // Whoever cancelled gets no complaint about the missing text
      fetchMock.mockImplementation(() =>
        Promise.resolve(replies.openai('', false)),
      );
      const cancelled = app
        .get(AiService)
        .generateStream(
          user.id,
          { provider: 'openai', model: 'cut-test', messages: [] },
          AbortSignal.abort(),
        );
      expect(await cancelled.next()).toMatchObject({ done: true });
    });
  });

  describe('profile', () => {
    it('changes the name and the password', async () => {
      await alice.patch('/api/auth/profile').send({ name: 'Al' }).expect(200);
      expect((await alice.get('/api/auth/profile')).body.name).toBe('Al');
      const change = (currentPassword: string, newPassword: string) =>
        alice.post('/api/auth/password').send({ currentPassword, newPassword });
      await change('wrong', 'a new password').expect(400);
      await change('correct horse', 'a new password').expect(200);
      const login = (password: string) =>
        request(app.getHttpServer())
          .post('/api/auth/login')
          .send({ email: 'alice@example.com', password });
      await login('correct horse').expect(401);
      await login('a new password').expect(200);
    });
  });

  describe('admin', () => {
    it('is closed to normal users', () =>
      alice.get('/api/admin/users').expect(403));

    it('makes a link to reset a password, and writes it down', async () => {
      const where = { email: 'mallory@example.com' };
      const { id } = await prisma.user.findUniqueOrThrow({ where });
      const url = `/api/admin/users/${id}/reset-link`;
      await alice.post(url).expect(403);
      await prisma.user.update({
        where: { email: 'alice@example.com' },
        data: { role: 'ADMIN' },
      });
      const { token } = (await alice.post(url).expect(201)).body;
      await prisma.user.update({
        where: { email: 'alice@example.com' },
        data: { role: 'USER' },
      });
      expect(
        await prisma.adminAudit.count({ where: { action: 'RESET_LINK' } }),
      ).toBe(1);
      // The same password, because later tests sign in with it
      await mallory
        .post('/api/auth/reset-password')
        .send({ token, password: 'correct horse' })
        .expect(200);
      await prisma.adminAudit.deleteMany({ where: { action: 'RESET_LINK' } });
    });

    it('suspends for real and can close sign-ups', async () => {
      const admin = request.agent(app.getHttpServer());
      await admin
        .post('/api/auth/login')
        .send({ email: 'eve@example.com', password: 'correct horse' })
        .expect(200);
      const { body } = await admin
        .get('/api/admin/users?search=mallory')
        .expect(200);
      expect(JSON.stringify(body)).not.toMatch(/passwordHash|aiConfig/);
      await admin
        .post(`/api/admin/users/${body.users[0].id}/suspend`)
        .send({ suspended: true })
        .expect(200);
      await mallory.get('/api/workspaces').expect(401);

      await admin
        .post('/api/admin/settings')
        .send({ key: 'allowSignups', value: false })
        .expect(200);
      await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({
          name: 'late',
          email: 'late@example.com',
          password: 'correct horse',
        })
        .expect(403);
    });
  });

  it('accepts widget ids from the browser and answers 409 when one is reused', async () => {
    const widget = { id: randomUUID(), pageId, title: 'Sales' };
    const res = await alice.post('/api/widgets').send(widget).expect(201);
    expect(res.body.id).toBe(widget.id);
    await alice.post('/api/widgets').send(widget).expect(409);
  });

  it('merges workspace settings, so one screen cannot wipe what another saved', async () => {
    const url = `/api/workspaces/${workspaceId}`;
    await alice
      .patch(url)
      .send({ settings: { parameters: [1] } })
      .expect(200);
    await alice
      .patch(url)
      .send({ settings: { templates: [2] } })
      .expect(200);
    expect((await alice.get(url)).body.settings).toEqual({
      parameters: [1],
      templates: [2],
    });
  });

  it('refuses to proxy to internal addresses', async () => {
    const res = await alice
      .post('/api/proxy')
      .send({ url: 'http://169.254.169.254/latest/meta-data' });
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  it('deletes an account with everything in it', async () => {
    await alice.delete('/api/auth/account').expect(200);
    await alice.get('/api/auth/profile').expect(401);
    expect(await prisma.workspace.count({ where: { id: workspaceId } })).toBe(
      0,
    );
    expect(await prisma.dataSource.count()).toBe(0);
  });
});
