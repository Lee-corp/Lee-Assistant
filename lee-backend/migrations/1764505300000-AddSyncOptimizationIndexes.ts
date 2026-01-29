import { MigrationInterface, QueryRunner } from "typeorm";

export class AddSyncOptimizationIndexes1764505300000 implements MigrationInterface {
    name = 'AddSyncOptimizationIndexes1764505300000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Index on opportunities.source_id (should already exist via UNIQUE constraint, but ensure it's there)
        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "IDX_opportunities_source_id" ON "opportunities" ("source_id")
        `);

        // Composite index on user_opportunities for the soft delete query
        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "IDX_user_opportunities_user_deleted" 
            ON "user_opportunities" ("user_id", "is_deleted_from_source") 
            WHERE "is_deleted_from_source" = false
        `);

        // Index on user_opportunities.opportunity_id for joins
        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "IDX_user_opportunities_opportunity_id" 
            ON "user_opportunities" ("opportunity_id")
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_user_opportunities_opportunity_id"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_user_opportunities_user_deleted"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_opportunities_source_id"`);
    }
}
