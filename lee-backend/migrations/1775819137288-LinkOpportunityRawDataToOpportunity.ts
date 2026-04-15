import { MigrationInterface, QueryRunner } from "typeorm";

export class LinkOpportunityRawDataToOpportunity1775819137288 implements MigrationInterface {
    name = 'LinkOpportunityRawDataToOpportunity1775819137288'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Make stage/close_date nullable on opportunities
        await queryRunner.query(`ALTER TABLE "opportunities" ALTER COLUMN "stage" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "opportunities" ALTER COLUMN "close_date" DROP NOT NULL`);

        // Add opportunity_id as NULLABLE first
        await queryRunner.query(`ALTER TABLE "opportunity_raw_data" ADD "opportunity_id" uuid`);

        // Backfill: set opportunity_id by joining on source_id
        await queryRunner.query(`
            UPDATE "opportunity_raw_data" rd
            SET "opportunity_id" = o."id"
            FROM "opportunities" o
            WHERE rd."source_id" = o."source_id"
        `);

        // Drop rows that could not be matched (orphan raw data without an opportunity)
        await queryRunner.query(`DELETE FROM "opportunity_raw_data" WHERE "opportunity_id" IS NULL`);

        // Now make it NOT NULL
        await queryRunner.query(`ALTER TABLE "opportunity_raw_data" ALTER COLUMN "opportunity_id" SET NOT NULL`);

        // Clean up old source_id column and constraints
        await queryRunner.query(`DROP INDEX "IDX_opportunity_raw_data_source_id"`);
        await queryRunner.query(`ALTER TABLE "opportunity_raw_data" DROP CONSTRAINT "UQ_opportunity_raw_data_source_id"`);
        await queryRunner.query(`ALTER TABLE "opportunity_raw_data" DROP COLUMN "source_id"`);

        // Add FK on opportunity_id (no unique constraint — matches lee-backend-v2 schema)
        await queryRunner.query(`ALTER TABLE "opportunity_raw_data" ADD CONSTRAINT "FK_opportunity_raw_data_opportunity_id" FOREIGN KEY ("opportunity_id") REFERENCES "opportunities"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Add source_id as NULLABLE first
        await queryRunner.query(`ALTER TABLE "opportunity_raw_data" ADD "source_id" character varying`);

        // Backfill: set source_id by joining on opportunity_id
        await queryRunner.query(`
            UPDATE "opportunity_raw_data" rd
            SET "source_id" = o."source_id"
            FROM "opportunities" o
            WHERE rd."opportunity_id" = o."id"
        `);

        // Now make it NOT NULL
        await queryRunner.query(`ALTER TABLE "opportunity_raw_data" ALTER COLUMN "source_id" SET NOT NULL`);

        // Drop FK on opportunity_id
        await queryRunner.query(`ALTER TABLE "opportunity_raw_data" DROP CONSTRAINT "FK_opportunity_raw_data_opportunity_id"`);

        // Restore old constraints + index on source_id and drop opportunity_id
        await queryRunner.query(`ALTER TABLE "opportunity_raw_data" ADD CONSTRAINT "UQ_opportunity_raw_data_source_id" UNIQUE ("source_id")`);
        await queryRunner.query(`CREATE INDEX "IDX_opportunity_raw_data_source_id" ON "opportunity_raw_data" ("source_id")`);
        await queryRunner.query(`ALTER TABLE "opportunity_raw_data" DROP COLUMN "opportunity_id"`);

        // Restore NOT NULL on opportunities.stage / close_date
        await queryRunner.query(`ALTER TABLE "opportunities" ALTER COLUMN "close_date" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "opportunities" ALTER COLUMN "stage" SET NOT NULL`);
    }

}
