-- CreateTable
CREATE TABLE "qr_identity_tokens" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "token" VARCHAR(128) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "is_revoked" BOOLEAN NOT NULL DEFAULT false,
    "revoked_at" TIMESTAMP(3),
    "last_scanned_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "qr_identity_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "news_bookmarks" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "article_url" VARCHAR(1000) NOT NULL,
    "title" VARCHAR(500) NOT NULL,
    "summary" TEXT,
    "category" VARCHAR(120) NOT NULL,
    "source_name" VARCHAR(200) NOT NULL,
    "image_url" VARCHAR(1000),
    "published_at" TIMESTAMP(3),
    "is_official" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "news_bookmarks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "qr_identity_tokens_token_key" ON "qr_identity_tokens"("token");

-- CreateIndex
CREATE INDEX "qr_identity_tokens_patient_id_is_revoked_idx" ON "qr_identity_tokens"("patient_id", "is_revoked");

-- CreateIndex
CREATE UNIQUE INDEX "news_bookmarks_user_id_article_url_key" ON "news_bookmarks"("user_id", "article_url");

-- AddForeignKey
ALTER TABLE "qr_identity_tokens" ADD CONSTRAINT "qr_identity_tokens_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "news_bookmarks" ADD CONSTRAINT "news_bookmarks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
