import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { Controller, Get, Req } from '@nestjs/common';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { applyTrustProxy } from './trust-proxy';

@Controller('ip')
class IpController {
  @Get()
  ip(@Req() req: { ip: string }) {
    return { ip: req.ip };
  }
}

let app: NestExpressApplication;

async function start(env: NodeJS.ProcessEnv) {
  const module = await Test.createTestingModule({ controllers: [IpController] }).compile();
  app = module.createNestApplication<NestExpressApplication>();
  applyTrustProxy(app, env);
  await app.init();
}

afterEach(() => app.close());

describe('applyTrustProxy', () => {
  it('uses the forwarded address when one hop is trusted', async () => {
    await start({ TRUST_PROXY_HOPS: '1' });
    const res = await request(app.getHttpServer()).get('/ip').set('X-Forwarded-For', '9.9.9.9');
    expect(res.body.ip).toBe('9.9.9.9');
  });

  it.each([{}, { TRUST_PROXY_HOPS: 'abc' }, { TRUST_PROXY_HOPS: '-1' }])(
    'ignores X-Forwarded-For when unset or invalid (%j)',
    async (env) => {
      await start(env);
      const res = await request(app.getHttpServer()).get('/ip').set('X-Forwarded-For', '9.9.9.9');
      expect(res.body.ip).not.toBe('9.9.9.9');
    },
  );
});
