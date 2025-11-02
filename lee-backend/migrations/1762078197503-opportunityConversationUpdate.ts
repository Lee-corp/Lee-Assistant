import { MigrationInterface, QueryRunner } from "typeorm";

export class OpportunityConversationUpdate1762078197503 implements MigrationInterface {
    name = 'OpportunityConversationUpdate1762078197503'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "documents" DROP CONSTRAINT "FK_11333da7e1aa5e7ac1e75092628"`);
        await queryRunner.query(`ALTER TABLE "opportunities" DROP CONSTRAINT "FK_cd8823fce4a196a703fbb6ec443"`);
        await queryRunner.query(`ALTER TABLE "opportunities" DROP CONSTRAINT "FK_025e60f720598db94e92b36d544"`);
        await queryRunner.query(`CREATE TABLE "user_opportunities" ("user_id" uuid NOT NULL, "opportunity_id" uuid NOT NULL, "conversation_id" uuid, CONSTRAINT "REL_c3002f974707998465a3453327" UNIQUE ("conversation_id"), CONSTRAINT "PK_0b6219247d4476c725de690888d" PRIMARY KEY ("user_id", "opportunity_id"))`);
        await queryRunner.query(`ALTER TABLE "documents" DROP COLUMN "opportunityId"`);
        await queryRunner.query(`ALTER TABLE "opportunities" DROP COLUMN "salesforce_opportunity_id"`);
        await queryRunner.query(`ALTER TABLE "opportunities" DROP COLUMN "userId"`);
        await queryRunner.query(`ALTER TABLE "opportunities" DROP CONSTRAINT "REL_025e60f720598db94e92b36d54"`);
        await queryRunner.query(`ALTER TABLE "opportunities" DROP COLUMN "conversation_id"`);
        await queryRunner.query(`ALTER TABLE "documents" ADD "opportunity_id" uuid`);
        await queryRunner.query(`ALTER TABLE "documents" ADD "user_id" uuid`);
        await queryRunner.query(`ALTER TABLE "opportunities" ADD "source_id" character varying NOT NULL`);
        await queryRunner.query(`ALTER TABLE "documents" ADD CONSTRAINT "FK_c4d4093558741fa2c457f9382c9" FOREIGN KEY ("opportunity_id") REFERENCES "opportunities"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "documents" ADD CONSTRAINT "FK_c7481daf5059307842edef74d73" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "user_opportunities" ADD CONSTRAINT "FK_0f0e85acc6183f92df168791393" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "user_opportunities" ADD CONSTRAINT "FK_ef001787e6fe6039263c28f37ca" FOREIGN KEY ("opportunity_id") REFERENCES "opportunities"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "user_opportunities" ADD CONSTRAINT "FK_c3002f974707998465a3453327e" FOREIGN KEY ("conversation_id") REFERENCES "conversation"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "user_opportunities" DROP CONSTRAINT "FK_c3002f974707998465a3453327e"`);
        await queryRunner.query(`ALTER TABLE "user_opportunities" DROP CONSTRAINT "FK_ef001787e6fe6039263c28f37ca"`);
        await queryRunner.query(`ALTER TABLE "user_opportunities" DROP CONSTRAINT "FK_0f0e85acc6183f92df168791393"`);
        await queryRunner.query(`ALTER TABLE "documents" DROP CONSTRAINT "FK_c7481daf5059307842edef74d73"`);
        await queryRunner.query(`ALTER TABLE "documents" DROP CONSTRAINT "FK_c4d4093558741fa2c457f9382c9"`);
        await queryRunner.query(`ALTER TABLE "opportunities" DROP COLUMN "source_id"`);
        await queryRunner.query(`ALTER TABLE "documents" DROP COLUMN "user_id"`);
        await queryRunner.query(`ALTER TABLE "documents" DROP COLUMN "opportunity_id"`);
        await queryRunner.query(`ALTER TABLE "opportunities" ADD "conversation_id" uuid`);
        await queryRunner.query(`ALTER TABLE "opportunities" ADD CONSTRAINT "REL_025e60f720598db94e92b36d54" UNIQUE ("conversation_id")`);
        await queryRunner.query(`ALTER TABLE "opportunities" ADD "userId" uuid`);
        await queryRunner.query(`ALTER TABLE "opportunities" ADD "salesforce_opportunity_id" character varying NOT NULL`);
        await queryRunner.query(`ALTER TABLE "documents" ADD "opportunityId" uuid`);
        await queryRunner.query(`DROP TABLE "user_opportunities"`);
        await queryRunner.query(`ALTER TABLE "opportunities" ADD CONSTRAINT "FK_025e60f720598db94e92b36d544" FOREIGN KEY ("conversation_id") REFERENCES "conversation"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "opportunities" ADD CONSTRAINT "FK_cd8823fce4a196a703fbb6ec443" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "documents" ADD CONSTRAINT "FK_11333da7e1aa5e7ac1e75092628" FOREIGN KEY ("opportunityId") REFERENCES "opportunities"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

}
