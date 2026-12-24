// Usage: npm run make-admin -- someone@example.com
const { PrismaClient } = require('@prisma/client');

const email = process.argv[2];
if (!email) throw new Error('Usage: npm run make-admin -- someone@example.com');

const prisma = new PrismaClient();
prisma.user
  .updateMany({ where: { email: { equals: email, mode: 'insensitive' } }, data: { role: 'ADMIN' } })
  .then(({ count }) => {
    console.log(count ? `${email} is now an admin.` : `No account found for ${email}. Sign up first.`);
    process.exitCode = count ? 0 : 1;
  })
  .finally(() => prisma.$disconnect());
