import { MigrationInterface, QueryRunner } from "typeorm";

export class AddIsDeletedUserFromSource1762089829810 implements MigrationInterface {
    name = 'AddIsDeletedUserFromSource1762089829810'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "opportunities" ADD "is_deleted_from_source" boolean NOT NULL DEFAULT false`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "opportunities" DROP COLUMN "is_deleted_from_source"`);
    }

}
