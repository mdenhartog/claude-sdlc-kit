import assert from "node:assert/strict";
import { test } from "node:test";
import { markdownToHtml, slug } from "../lib/markdown.mjs";

test("headings get stable ids; the first h1 can be dropped", () => {
  const html = markdownToHtml("# Title\n\n## Part A — Check your tools\n\n### B1. Make it", { dropTitle: true });
  assert.doesNotMatch(html, /<h1/);
  assert.match(html, /<h2 id="part-a-check-your-tools">Part A — Check your tools<\/h2>/);
  assert.match(html, /<h3 id="b1-make-it">B1\. Make it<\/h3>/);
  assert.equal(slug("When something goes wrong"), "when-something-goes-wrong");
});

test("tables become scrollable tables with header cells; escaped pipes stay inside a cell", () => {
  const html = markdownToHtml("| Tool | Check |\n|---|---|\n| Git | `git --version` |\n| Pipe | a \\| b |");
  assert.match(html, /<div class="table-wrap"><table>/);
  assert.match(html, /<th scope="col">Tool<\/th>/);
  assert.match(html, /<td data-label="Check"><code>git --version<\/code><\/td>/, "each cell knows its column name, for the stacked phone layout");
  assert.match(html, /<td data-label="Check">a \| b<\/td>/);
});

test("fenced code keeps its text exactly and escaped; a language becomes a class", () => {
  const html = markdownToHtml("```powershell\nnode scripts/new-project.mjs --name \"Todo <List>\"\n```");
  assert.match(html, /<pre class="lang-powershell"><code>node scripts\/new-project\.mjs --name &quot;Todo &lt;List&gt;&quot;<\/code><\/pre>/);
});

test("lists, quotes, rules, links and inline formatting", () => {
  const html = markdownToHtml("- one **bold**\n- two *em*\n\n1. first\n2. second\n\n> note with [a link](#part-a)\n\n---\n\nplain text");
  assert.match(html, /<ul><li>one <strong>bold<\/strong><\/li><li>two <em>em<\/em><\/li><\/ul>/);
  assert.match(html, /<ol><li>first<\/li><li>second<\/li><\/ol>/);
  assert.match(html, /<blockquote><p>note with <a href="#part-a">a link<\/a><\/p><\/blockquote>/);
  assert.match(html, /<hr>/);
  assert.match(html, /<p>plain text<\/p>/);
});

test("raw HTML in the source is shown as text, and unsafe links are dropped", () => {
  const html = markdownToHtml("<script>alert(1)</script> and [x](javascript:alert(1))");
  assert.doesNotMatch(html, /<script/);
  assert.doesNotMatch(html, /href="javascript/);
});
