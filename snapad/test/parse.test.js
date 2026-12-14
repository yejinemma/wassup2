import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseProduct, decodeEntities } from '../lib/parse.js';

test('Open Graph와 상품 가격 메타 태그를 읽는다 (카페24 형태)', () => {
  const html = `<html><head>
    <meta property="og:title" content="[무료배송] 데일리 린넨 셔츠 (3color)" />
    <meta property="og:image" content="//cdn.example.com/shirt.jpg">
    <meta content="39900" property="product:sale_price:amount">
    <meta property="product:price:amount" content="39900">
    <meta property="product:original_price:amount" content="59000">
    <meta property="og:site_name" content="예시몰">
    <meta name="description" content="시원한 린넨 소재 &amp; 여유로운 핏">
  </head></html>`;
  const p = parseProduct(html, 'https://shop.example.com/product/1');
  assert.equal(p.title, '[무료배송] 데일리 린넨 셔츠 (3color)');
  assert.equal(p.image, 'https://cdn.example.com/shirt.jpg');
  assert.equal(p.price, 39900);
  assert.equal(p.originalPrice, 59000);
  assert.equal(p.brand, '예시몰');
  assert.equal(p.description, '시원한 린넨 소재 & 여유로운 핏');
});

test('JSON-LD Product(@graph 안쪽 포함)를 메타 태그보다 우선한다', () => {
  const html = `<title>무시될 제목</title>
    <meta property="og:title" content="OG 제목">
    <script type="application/ld+json">{"@context":"https://schema.org","@graph":[
      {"@type":"WebSite","name":"사이트"},
      {"@type":"Product","name":"무선 이어폰 프로","image":["/img/ear.png"],
       "brand":{"@type":"Brand","name":"사운드랩"},
       "offers":{"@type":"Offer","price":"129,000","priceCurrency":"KRW"}}]}</script>`;
  const p = parseProduct(html, 'https://store.example.com/p/9');
  assert.equal(p.title, '무선 이어폰 프로');
  assert.equal(p.image, 'https://store.example.com/img/ear.png');
  assert.equal(p.price, 129000);
  assert.equal(p.brand, '사운드랩');
});

test('메타 정보가 없으면 <title>과 첫 이미지, 도메인으로 대신한다', () => {
  const html = `<title>머그컵 &#8211; 홈카페</title><body><img alt="" src="/mug.jpg"></body>`;
  const p = parseProduct(html, 'https://www.mugshop.kr/item');
  assert.equal(p.title, '머그컵 – 홈카페');
  assert.equal(p.image, 'https://www.mugshop.kr/mug.jpg');
  assert.equal(p.price, null);
  assert.equal(p.brand, 'mugshop.kr');
});

test('정가가 판매가보다 낮거나 같으면 할인으로 보지 않는다', () => {
  const html = `<meta property="product:price:amount" content="10000"><meta property="product:original_price:amount" content="10000">`;
  assert.equal(parseProduct(html, 'https://a.com').originalPrice, null);
});

test('HTML 엔티티를 풀어 준다', () => {
  assert.equal(decodeEntities('A &amp; B &#x2764; &lt;3'), 'A & B ❤ <3');
});
