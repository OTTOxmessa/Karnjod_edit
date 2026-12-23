import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import * as express from 'express';
import { existsSync } from 'fs';
import { join } from 'path';
import { AppModule } from './app.module';
import { renderPrivacyHtml, renderTermsHtml } from './legal/legal-pages';

async function bootstrap() {
  // rawBody: true จำเป็น เพราะต้องใช้ body ดิบไปตรวจ X-Line-Signature
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.enableCors({ origin: true });
  app.enableShutdownHooks();

  const expressApp = app.getHttpAdapter().getInstance();
  expressApp.set('trust proxy', 1);

  // Healthcheck สำหรับ Railway
  expressApp.get('/health', (_req: express.Request, res: express.Response) => {
    res.status(200).json({ status: 'ok' });
  });

  // หน้า PDPA ใช้โดเมนเดียวกับ Webhook และ LIFF
  expressApp.get('/privacy', (_req: express.Request, res: express.Response) => {
    res.type('html').send(renderPrivacyHtml());
  });
  expressApp.get('/terms', (_req: express.Request, res: express.Response) => {
    res.type('html').send(renderTermsHtml());
  });

  // เสิร์ฟหน้า LIFF ที่ build แล้วที่ /liff (ใช้พอร์ตเดียวกับ Webhook ได้)
  const liffDist = [
    join(process.cwd(), 'apps', 'liff', 'dist'),
    join(process.cwd(), '..', 'liff', 'dist'),
  ].find((dir) => existsSync(join(dir, 'index.html')));

  if (liffDist) {
    expressApp.use('/liff', express.static(liffDist));
    expressApp.use(
      '/liff',
      (req: express.Request, res: express.Response, next: express.NextFunction) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          next();
          return;
        }
        res.sendFile(join(liffDist, 'index.html'));
      },
    );
  }

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
}
bootstrap();