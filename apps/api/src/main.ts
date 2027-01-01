import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });

  // Simulação da IA envia anexos como dataURL base64 no corpo JSON
  // (o padrão do body-parser é 100 KB e rejeita imagens com 413).
  app.useBodyParser('json', { limit: '16mb' });

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        baseUri: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
  }));
  app.use(cookieParser());
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();

  await app.listen(Number(process.env.PORT ?? 37214));
}

void bootstrap();
