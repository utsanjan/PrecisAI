import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlToArticle } from "../api/extract.js";

test("htmlToArticle keeps article text and drops page chrome", () => {
  const para = "This sentence is part of the article body and should be kept. ".repeat(5);
  const html = `<html><head><title>Fallback &amp; Title</title>
    <meta property="article:published_time" content="2024-01-02"></head>
    <body><nav>Menu Home About</nav><script>var secret = 1;</script>
    <article><h1>Big &quot;Heading&quot;</h1><p>${para}</p><p>Second &#8220;quoted&#8221; paragraph.</p></article>
    <footer>Footer links</footer></body></html>`;
  const a = htmlToArticle(html);
  assert.equal(a.title, "Fallback & Title");
  assert.equal(a.publishedTime, "2024-01-02");
  assert.match(a.text, /^Big "Heading"\n\nThis sentence/);
  assert.match(a.text, /Second “quoted” paragraph\./);
  assert.doesNotMatch(a.text, /Menu|secret|Footer/);
});

test("htmlToArticle falls back to all text for pages without paragraphs", () => {
  const body = "Words in a table layout without paragraph tags. ".repeat(10);
  const a = htmlToArticle(`<html><head><title>Old</title></head><body><font>${body}</font></body></html>`);
  assert.equal(a.title, "Old");
  assert.ok(a.text.includes("table layout"));
});
