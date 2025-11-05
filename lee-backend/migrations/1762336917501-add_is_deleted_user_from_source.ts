import { MigrationInterface, QueryRunner } from "typeorm";

export class AddIsDeletedUserFromSource1762336917501 implements MigrationInterface {
    name = 'AddIsDeletedUserFromSource1762336917501'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "user_opportunities" ADD "is_deleted_from_source" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "opportunities" ADD CONSTRAINT "UQ_67b588b6ae0775dd5e1b37320fa" UNIQUE ("source_id")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "opportunities" DROP CONSTRAINT "UQ_67b588b6ae0775dd5e1b37320fa"`);
        await queryRunner.query(`ALTER TABLE "user_opportunities" DROP COLUMN "is_deleted_from_source"`);
    }

}
