import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSyncStatus1770069465468 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE TABLE "sync_status" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "user_id" character varying NOT NULL,
                "status" character varying NOT NULL DEFAULT 'pending',
                "total_records" integer NOT NULL DEFAULT 0,
                "saved_records" integer NOT NULL DEFAULT 0,
                "current_batch" integer NOT NULL DEFAULT 0,
                "total_batches" integer NOT NULL DEFAULT 0,
                "error" text,
                "started_at" TIMESTAMP NOT NULL DEFAULT now(),
                "completed_at" TIMESTAMP,
                "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_sync_status" PRIMARY KEY ("id")
            )
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "sync_status"`);
  }
}
