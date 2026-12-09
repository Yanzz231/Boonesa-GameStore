import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../app.module';
import { SqliteService } from '../database/sqlite.service';

describe('TransactionsController (POST /transactions/purchase)', () => {
  let app: INestApplication;
  let sqliteService: SqliteService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule], 
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    sqliteService = app.get(SqliteService);

    await sqliteService.exec('DELETE FROM transactions');
    await sqliteService.run(
      "UPDATE game_keys SET status = 'AVAILABLE'",
    );
    await sqliteService.run(
      "UPDATE game_keys SET status = 'SOLD' WHERE game_id = 2",
    );
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  test('a. Successful Purchase Workflow', async () => {
    const res = await request(app.getHttpServer())
      .post('/transactions/purchase')
      .send({ user_id: 1, game_id: 1 });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('key'); 

    const updatedKey = await sqliteService.get<{ status: string }>(
      'SELECT status FROM game_keys WHERE key_code = ?',
      [res.body.key],
    );

    expect(updatedKey).not.toBeNull();
    expect(updatedKey?.status).toBe('SOLD');
  });

  test('b. Out of Stock Validation', async () => {
    const countBefore = await sqliteService.get<{ count: number }>(
      'SELECT COUNT(*) as count FROM transactions',
    );

    const res = await request(app.getHttpServer())
      .post('/transactions/purchase')
      .send({ user_id: 1, game_id: 2 });

    expect(res.status).toBe(400);

    const countAfter = await sqliteService.get<{ count: number }>(
      'SELECT COUNT(*) as count FROM transactions',
    );
    expect(countAfter?.count).toBe(countBefore?.count);
  });

  test('c. Not Found Game', async () => {
    const res = await request(app.getHttpServer())
      .post('/transactions/purchase')
      .send({ user_id: 1, game_id: 99999 });

    expect(res.status).toBe(404);
  });
});