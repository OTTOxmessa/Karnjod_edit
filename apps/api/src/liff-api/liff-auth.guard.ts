import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type LiffUser = {
  lineUserId: string;
  displayName?: string;
  pictureUrl?: string;
};

export type LiffRequest = {
  headers: Record<string, string | string[] | undefined>;
  liffUser?: LiffUser;
};

type CachedToken = { user: LiffUser; expiresAt: number };

@Injectable()
export class LiffAuthGuard implements CanActivate {
  private readonly cache = new Map<string, CachedToken>();

  constructor(private readonly config: ConfigService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<LiffRequest>();
    const rawAuth = req.headers.authorization;
    const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing Bearer token');
    }

    const token = authHeader.slice(7).trim();
    if (!token) throw new UnauthorizedException('Empty token');

    // โหมดพัฒนาในเบราว์เซอร์ (ทำงานเฉพาะเมื่อตั้ง LIFF_DEV_USER_ID และไม่ใช่ production)
    const devUserId = this.config.get<string>('LIFF_DEV_USER_ID');
    if (process.env.NODE_ENV !== 'production' && devUserId && token === 'dev') {
      req.liffUser = { lineUserId: devUserId, displayName: 'Dev User' };
      return true;
    }

    const cached = this.cache.get(token);
    if (cached && cached.expiresAt > Date.now()) {
      req.liffUser = cached.user;
      return true;
    }

    const channelId = this.config.get<string>('LINE_LOGIN_CHANNEL_ID');
    if (!channelId) {
      throw new UnauthorizedException('LINE_LOGIN_CHANNEL_ID is not configured');
    }

    const res = await fetch('https://api.line.me/oauth2/v2.1/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ id_token: token, client_id: channelId }),
    });

    if (!res.ok) {
      throw new UnauthorizedException('Invalid or expired LINE ID token');
    }

    const data = (await res.json()) as {
      sub?: string;
      name?: string;
      picture?: string;
      exp?: number;
    };
    if (!data.sub) throw new UnauthorizedException('Invalid token payload');

    const user: LiffUser = {
      lineUserId: data.sub,
      displayName: data.name,
      pictureUrl: data.picture,
    };

    const tokenExpMs = data.exp ? data.exp * 1000 : Date.now() + 60_000;
    this.cache.set(token, {
      user,
      expiresAt: Math.min(Date.now() + 60_000, tokenExpMs),
    });

    req.liffUser = user;
    return true;
  }
}