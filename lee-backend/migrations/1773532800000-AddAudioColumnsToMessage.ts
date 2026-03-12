import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAudioColumnsToMessage1773532800000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "message"
      ADD COLUMN "audio_base64" text,
      ADD COLUMN "audio_mime_type" character varying
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "message"
      DROP COLUMN "audio_mime_type",
      DROP COLUMN "audio_base64"
    `);
  }
}
