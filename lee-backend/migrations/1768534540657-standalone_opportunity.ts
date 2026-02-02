import { MigrationInterface, QueryRunner } from "typeorm";

export class StandaloneOpportunity1768534540657 implements MigrationInterface {
    name = 'StandaloneOpportunity1768534540657'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "opportunities" ALTER COLUMN "source_id" DROP NOT NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "opportunities" ALTER COLUMN "source_id" SET NOT NULL`);
    }

}
