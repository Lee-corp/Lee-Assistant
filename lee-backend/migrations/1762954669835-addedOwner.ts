import { MigrationInterface, QueryRunner } from "typeorm";

export class AddedOwner1762954669835 implements MigrationInterface {
    name = 'AddedOwner1762954669835'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "user_opportunities" ADD "is_owner" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "users" ADD "sf_connection_refresh" character varying`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "sf_connection_refresh"`);
        await queryRunner.query(`ALTER TABLE "user_opportunities" DROP COLUMN "is_owner"`);
    }

}
