import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "web"."enum_link_opportunities_kind" AS ENUM('unlinked-mention', 'broken-link', 'listing', 'featured-business', 'press-request', 'resource-page');
  CREATE TYPE "web"."enum_link_opportunities_state" AS ENUM('new', 'sent', 'won', 'lost', 'skip');
  CREATE TYPE "web"."enum_link_opportunities_found_by" AS ENUM('claude', 'editor');
  CREATE TABLE "web"."link_opportunities" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"site" varchar NOT NULL,
  	"kind" "web"."enum_link_opportunities_kind" NOT NULL,
  	"status" "web"."enum_link_opportunities_state" DEFAULT 'new' NOT NULL,
  	"url" varchar NOT NULL,
  	"key" varchar,
  	"our_page" varchar,
  	"evidence" varchar NOT NULL,
  	"contact_name" varchar,
  	"contact_email" varchar,
  	"contact_form_url" varchar,
  	"draft_subject" varchar,
  	"draft_body" varchar,
  	"deadline" timestamp(3) with time zone,
  	"found_at" timestamp(3) with time zone NOT NULL,
  	"found_by" "web"."enum_link_opportunities_found_by" DEFAULT 'claude',
  	"sent_at" timestamp(3) with time zone,
  	"link_seen_at" timestamp(3) with time zone,
  	"notes" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "web"."payload_locked_documents_rels" ADD COLUMN "link_opportunities_id" integer;
  CREATE INDEX "link_opportunities_kind_idx" ON "web"."link_opportunities" USING btree ("kind");
  CREATE INDEX "link_opportunities_status_idx" ON "web"."link_opportunities" USING btree ("status");
  CREATE UNIQUE INDEX "link_opportunities_key_idx" ON "web"."link_opportunities" USING btree ("key");
  CREATE INDEX "link_opportunities_found_at_idx" ON "web"."link_opportunities" USING btree ("found_at");
  CREATE INDEX "link_opportunities_updated_at_idx" ON "web"."link_opportunities" USING btree ("updated_at");
  CREATE INDEX "link_opportunities_created_at_idx" ON "web"."link_opportunities" USING btree ("created_at");
  ALTER TABLE "web"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_link_opportunities_fk" FOREIGN KEY ("link_opportunities_id") REFERENCES "web"."link_opportunities"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_link_opportunities_id_idx" ON "web"."payload_locked_documents_rels" USING btree ("link_opportunities_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "web"."link_opportunities" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "web"."link_opportunities" CASCADE;
  ALTER TABLE "web"."payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_link_opportunities_fk";
  
  DROP INDEX "web"."payload_locked_documents_rels_link_opportunities_id_idx";
  ALTER TABLE "web"."payload_locked_documents_rels" DROP COLUMN "link_opportunities_id";
  DROP TYPE "web"."enum_link_opportunities_kind";
  DROP TYPE "web"."enum_link_opportunities_state";
  DROP TYPE "web"."enum_link_opportunities_found_by";`)
}
