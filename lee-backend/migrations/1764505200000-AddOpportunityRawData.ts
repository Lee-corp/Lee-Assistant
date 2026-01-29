import { MigrationInterface, QueryRunner } from "typeorm";

export class AddOpportunityRawData1764505200000 implements MigrationInterface {
    name = 'AddOpportunityRawData1764505200000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE "opportunity_raw_data" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "source_id" character varying NOT NULL,
                "synced_at" TIMESTAMP NOT NULL,
                "raw_data" jsonb NOT NULL,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_opportunity_raw_data_source_id" UNIQUE ("source_id"),
                CONSTRAINT "PK_opportunity_raw_data" PRIMARY KEY ("id")
            )
        `);
        
        // Create index on source_id for faster lookups
        await queryRunner.query(`
            CREATE INDEX "IDX_opportunity_raw_data_source_id" ON "opportunity_raw_data" ("source_id")
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "IDX_opportunity_raw_data_source_id"`);
        await queryRunner.query(`DROP TABLE "opportunity_raw_data"`);
    }
}
