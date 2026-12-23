import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });
  configureApp(app);
  app.enableShutdownHooks();

  // Off unless asked for, so that a plain start does not publish them
  if (
    process.env.NODE_ENV === 'development' ||
    process.env.npm_lifecycle_event === 'dev' // npm run dev, without shell syntax Windows lacks
  ) {
    const config = new DocumentBuilder()
      .setTitle('Pivotal Pro AI API')
      .setVersion('1.0')
      .addCookieAuth('jwt')
      .build();
    SwaggerModule.setup(
      'api/docs',
      app,
      SwaggerModule.createDocument(app, config),
    );
  }

  const port = Number(process.env.PORT) || 3000;
  await app.listen(port, '0.0.0.0');
  Logger.log(`Pivotal Pro AI is running on port ${port}`, 'Bootstrap');
}
void bootstrap();
