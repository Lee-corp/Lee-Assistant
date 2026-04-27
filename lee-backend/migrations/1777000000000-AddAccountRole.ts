import { MigrationInterface, QueryRunner } from "typeorm";

export class AddAccountRole1777000000000 implements MigrationInterface {
    name = 'AddAccountRole1777000000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DO $$ BEGIN
            IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
                CREATE TYPE "user_role" AS ENUM ('user', 'admin');
            END IF;
        END $$;`);
        await queryRunner.query(`ALTER TABLE "accounts" ADD "role" "user_role" NOT NULL DEFAULT 'user'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "accounts" DROP COLUMN "role"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "user_role"`);
    }
}
