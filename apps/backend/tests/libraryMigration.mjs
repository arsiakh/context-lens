import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const a = "10000000-0000-4000-8000-000000000001";
const b = "10000000-0000-4000-8000-000000000002";
const sql = async (query, args = []) => (await db.query(query, args)).rows;
const asUser = (id) => db.exec(`reset role; set role authenticated; set request.jwt.claim.sub = '${id}'`);
const order = (book, mode, ids) => sql("select set_library_order($1,$2,$3)", [book, mode, ids]);
try {
  await db.exec(`create schema auth; create role anon; create role authenticated;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${a}'), ('${b}');
    create function auth.uid() returns uuid language sql stable as $$ select current_setting('request.jwt.claim.sub',true)::uuid $$;
    grant usage on schema auth,public to authenticated, anon;
    alter default privileges in schema public grant all on tables to anon, authenticated;`);
  const dir = new URL("../../../supabase/migrations/", import.meta.url);
  const upgrade = "20261222010000_library_organization.sql";
  const migrate = (name) => db.exec(readFileSync(new URL(name, dir), "utf8"));
  for (const name of readdirSync(dir)
    .sort()
    .filter((name) => name.endsWith(".sql") && name < upgrade))
    await migrate(name);
  await asUser(a);
  const [{ id }] = await sql("select upsert_book('A Book') id");
  const insert = (text) =>
    sql(
      "insert into notes(user_id,book_id,passage_text,annotations) values(auth.uid(),$1,$2,'{}') returning id",
      [id, text],
    );
  await insert("One");
  await insert("Two");
  await sql(
    "update notes set created_at = case passage_text when 'One' then '2025-01-01'::date else '2025-02-01'::date end",
  );
  await db.exec("reset role");
  // Mirror pre-migration installations that had only a single-column book reference.
  await db.exec("alter table notes drop constraint notes_book_owner_fk; alter table notes add foreign key(book_id) references books(id) on delete cascade");
  await migrate(upgrade);
  assert.equal((await sql("select count(*)::int n from pg_constraint where conrelid='notes'::regclass and conname='notes_book_owner_fk'"))[0].n, 1);
  await migrate("20261222020000_analysis_limit.sql");
  await db.exec("set role anon");
  await assert.rejects(sql("select * from library_books"), { code: "42501" });
  await asUser(a);
  const notes = () => sql("select id,passage_number,title,passage_text from notes order by passage_number");
  assert.deepEqual(
    (await notes()).map((n) => [n.passage_number, n.title, n.passage_text]),
    [
      [1, null, "One"],
      [2, null, "Two"],
    ],
  );
  await insert("Old client");
  const rows = await notes();
  assert.equal(rows[2].passage_number, 3);
  assert.equal(Number((await sql("select * from library_books"))[0].passage_count), 3);
  await sql("update books set author='Edited', is_pinned=true");
  await sql("select save_library_book('a book','Hint')");
  assert.equal((await sql("select * from books"))[0].author, "Edited");
  await sql("update notes set title='Manual', is_pinned=true where passage_number=2");
  const ids = rows.map((n) => n.id).reverse();
  await order(null, "custom", [id]);
  await order(id, "custom", ids);
  await order(id, "oldest", null);
  await assert.rejects(order(id, "custom", [ids[0], ids[0], ids[2]]));
  assert.equal((await sql("select notes_sort_mode from books"))[0].notes_sort_mode, "oldest");
  assert.deepEqual(
    (await sql("select id from notes order by sort_position")).map((n) => n.id),
    ids,
  );
  await asUser(b);
  for (const table of ["books", "notes", "library_books", "library_preferences"])
    assert.deepEqual(await sql("select * from " + table), []);
  await assert.rejects(order(id, "custom", ids));
  await assert.rejects(order(null, "custom", [id]));
  await assert.rejects(insert("Wrong owner"));
  assert.deepEqual(await sql("update notes set title='Foreign' returning id"), []);
  await sql("select save_library_book('A Book','Other Author')");
  await asUser(a);
  assert.equal((await notes())[1].title, "Manual");
  await assert.rejects(sql("update notes set passage_number=42"));
  const reserve = async () => (await sql("select reserve_analysis() as seconds"))[0].seconds;
  for (let i = 0; i < 20; i++) assert.equal(await reserve(), 0);
  assert.ok((await reserve()) > 0);
  await assert.rejects(sql("delete from analysis_windows"), { code: "42501" });
  await asUser(b);
  assert.equal(await reserve(), 0);
  await db.exec("reset role; set role anon");
  await assert.rejects(reserve(), { code: "42501" });
  await db.exec("reset role; update analysis_windows set requests = array[now() - interval '61 minutes']");
  await asUser(a);
  assert.equal(await reserve(), 0);
  console.log("PASS sliding hourly limits, account isolation and expiry");
  console.log(
    "PASS library upgrade, legacy inserts, shared authors, stable numbering, atomic ordering and owner isolation",
  );
} finally {
  await db.close();
}
