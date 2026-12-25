// Only Example names in the website check's files (2026-12-25). This repo is public, and the check is tried on real websites, so nothing of a stranger may stay behind.
// It works the other way round: it knows no real name, only what IS allowed. Anything that looks like a web address, a business name, a phone number, a postcode,
// a street, a picture file or a text in Chinese, Tamil, Jawi or another writing must be on the list below, or `npm test` fails.
// New Example text in a test? Invent it, then put it on the list. Never put something on the list that came from a real website.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { decode } from '../src/lib/site-check.js';

const words = (t) => new Set(t.trim().split(/\s+/));
const phrases = (t) => new Set(t.split('|').map((x) => x.trim().toLowerCase()));

const ALLOWED = {
  hosts: words(`
    example.com www.example.com m.example.com local.example.com stand-in.example.com example.net www.example.net new-bakery.example.net other.example.net example.com.my www.example.com.my one.weebly.com two.weebly.com lh3.googleusercontent.com
    example-bakery.com.my www.example-bakery.com.my -example.com example-.com mple.com exam_ple.com a.com b.com 例子.com xn--fsqu00a.com notseoxpert.my myfacebook.com
    seoxpert.my www.seoxpert.my insight.seoxpert.my foresight.seoxpert.my seoxpert.dev client.seoxpert.dev seoxpert-site.pages.dev some-branch.seoxpert-site.pages.dev x.seoxpert-site.pages.dev
    xpertinsight.pages.dev some-branch.xpertinsight.pages.dev xpertforesight.pages.dev
    nip.io 127.0.0.1.nip.io sslip.io local-ip.co 10-0-0-1.sslip.io xip.io xip.name traefik.me localtest.me lvh.me a.lvh.me vcap.me lacolhost.com rbndr.us 7f000001.0a000001.rbndr.us backname.io lan.direct localho.st routerlogin.net routerlogin.com tplinkwifi.net tplinklogin.net router.asus.com asusrouter.com workers.dev
    facebook.com www.facebook.com m.facebook.com fb.com fb.me m.me instagram.com tiktok.com www.tiktok.com linktree.com linktr.ee wa.me 2fwa.me whatsapp.com api.whatsapp.com wa.link wasap.my t.me telegram.me line.me
    youtube.com youtu.be x.com twitter.com linkedin.com threads.net threads.com xiaohongshu.com xhslink.com rednote.com shopee.com.my shopee.com shopee.sg lazada.com.my www.lazada.com.my lazada.com lazada.sg
    carousell.com.my carousell.com carousell.sg mudah.my maps.app maps.app.goo.gl maps.google.com maps.google.com.my g.page google.com www.google.com google.com.my goo.gl g.co
    static.wixstatic.com static.parastorage.com cdn.shopify.com static1.squarespace.com easystore.co www.blogger.com googleusercontent.com
    developers.cloudflare.com developers.openai.com support.claude.com developers.facebook.com developer.amazon.com duckduckgo.com developers.google.com docs.perplexity.ai docs.mistral.ai support.apple.com www.bing.com www.sitemaps.org www.w3.org schema.org
    www.rfc-editor.org www.iana.org www.loc.gov
    sites.google.com wixsite.com one.wixsite.com github.io one.github.io github.com my.canva.site one.my.canva.site wixstudio.com one.wixstudio.com notion.site one.notion.site site-example.com site-example.net old.example.net files.example.net staging.example.com dev2.example.com test.example.com shop.example.com devon.example.com cakes.example.net bread.example.net`), // Example names, our own, the public platforms the address filter knows, and official help pages
  ips: words(`
    0.0.0.0 0.1.2.3 1.1.1.1 1.2.3.4 1.2.3.256 8.8.8.8 9.255.255.255 10.0.0.0 10.0.0.1 010.0.0.1 10.0.0.5 10.1.2.3 10.255.255.255 11.0.0.1 37.0.0.1 93.184.215.14 100.63.255.255 100.64.0.0 100.64.0.1 100.64.1.1
    100.127.255.255 100.128.0.1 126.255.255.255 127.0.0.0 127.0.0.1 0177.0.0.1 127.255.255.254 128.0.0.1 169.253.0.1 169.254.0.0 169.254.0.1 169.254.169.254 172.15.255.255 172.16.0.0 172.16.0.1 172.16.5.5
    172.31.255.255 172.32.0.1 192.0.0.0 192.0.0.1 192.0.2.0 192.0.2.1 192.31.196.0 192.52.193.0 192.88.99.0 192.88.99.1 192.167.255.255 192.168.0.0 192.168.0.1 192.168.1.1 192.168.255.255 192.169.0.1
    192.175.48.0 192.31.195.1 192.31.196.1 192.31.197.1 192.52.192.1 192.52.193.1 192.52.194.1 192.175.47.1 192.175.48.1 192.175.49.1 198.17.255.255 198.18.0.0 198.18.0.1 198.19.255.255 198.20.0.1 198.51.100.0 198.51.100.1 203.0.113.0 203.0.113.9 223.255.255.255 224.0.0.0 224.0.0.1 239.255.255.250 240.0.0.0 240.0.0.1 255.255.255.255 168.63.129.15 168.63.129.16 168.63.129.17`),
  numbers: words('0000000000 0000000000000000 60000000000 0100000000 0300000000 600000000000 2130706433 134744072 2852039166 017700000001 1000000 1048576 1100000 000000000 1400000 8896518'), // Example phone numbers are all zeros; the rest are sizes, IP addresses as one number, and the number of a help page
  five: words('12345 15000 17000 20000 30000 40000 60000 65536'),
  streets: phrases('Lot 1234'),
  pictures: phrases('IMG_2041.jpg | a.jpg | big picture.jpg | l.png | line.png | logo.png | menu.png | photo.JPG | share.jpg | spacer.gif | report.png | picture.png | menu.pdf | a.pdf | a.png | coming-soon-a.jpg | coming-soon.jpg | share-bg.jpg'),
  writing: words(`
    本站 新店 新品即将推出，敬请期待 新品 新品即将推出 分店 首页 首頁 主页 主頁 欢迎 歡迎 欢迎光临 官网 官方网站 最新消息 心国國 心 即将 即將 推出 上线 上線 正在 建设 建設 我们的 我們的 全新 新 网店 網店 目前 现在 現在 还在 還在 仍在 关于我们 關於我們 联系我们 聯絡我們 产品 產品 即将推出 产品即将推出 即將推出 建设中 建設中 维护 維護 敬请期待 敬請期待
    示例建设中心 网站建设 网站建设中遇到问题 我们帮你 建设中的项目 我们的网站建设公司 网站建设中 网站正在建设中 我们的新网站即将推出
    此该該本 该該此本 此 域名 網域 网域 出售 待售 您的 你的 账户 帳戶 账号 帳號 主机 主機 现 現 已经 已經 已 被 暂停 暫停 停用 过期 過期 到期 服务 服務 使用 访问 訪問 抱歉 照常 营业 營業 时间 時間 每 天日 升级 升級
    例子面包店 域名出售 此域名出售 新网站即将上线 网站维护中 网站已暂停 该网站已被暂停 எடுத்துக்காட்டு
    天 小 时時 分 钟鐘 秒 还還仍 在 建 设設 施工 维維 护護 升 级級 更新 改版 制製 作 我 们們 本 网網 站 官 站页頁 即 将將 上 线線 敬 请請 期待 稍 后後 再 来來试試 访訪 问問 回 来來 感 谢謝 耐心 等 待候 支持 理解 谅諒 解 原 见見 关關 注 对對 不起 不便 造成
    带帶 之 处處 联聯 系繫络絡 微信 脸臉 书書 红紅 很快 现現 尚未 完成 准 备備 欢歡 迎 光 临臨 版 权權 所有 请請您你的新了将將会會在还還与與和给給此该該再 首 页頁 主 于於 至 到 电话 電話 会 會 了 您你 我们回来了 全新推出 让您的网站即将上线 我们很快回来 我们的网站即将上线
    示例电影 月 日 网站建设与维护 感谢您的支持
    我们 我們 本公司 公司 的 官方 官網 网站 網站 网页 網頁 光临 光臨 来到 來到 您 有限公司 吉隆坡 雪兰莪 雪蘭莪 槟城 檳城 怡保 新山 柔佛 马六甲 馬六甲 沙巴 砂拉越 古晋 古晉 马来西亚 馬來西亞
    例子 示例 示例面包店 面包店 面包 中 你 欢迎来到例子面包店 每天早上新鲜出炉的面包和蛋糕 每天早上新鲜出炉的面包 每天新鲜出炉 吉隆坡新鲜面包与生日蛋糕 示例面包店每天早上新鲜出炉面包和生日蛋糕 欢迎来电订购 当天即可取货 欢迎光临我们的公司网站首页 全马来西亚`), // words every website uses (home, about us, coming soon), the names of large areas in Malaysia, and the Example bakery
  // Words with a capital letter in the middle of a sentence, and every word in the title, heading, description or picture text of an Example page.
  words: words(`
    example bakery shop tea sdn bhd bread cake cakes birthday buns roti kek kedai contoh segar hari jadi satu setiap fresh daily halal loaf something delivery day buy order now just your you the and for this that not one two our
    home index welcome untitled document page pages site website websites official title description heading latest news coming soon parking parked domain sale registered loading login log verify verified human moment wait
    laman utama halaman rasmi akan datang dan kami hubungi telefon malay malaysia petaling jaya penang kepong batu caves kuala lumpur selangor chinese english indonesian japanese korean tamil burmese selamat datang homepage web opening hans thai
    google googlebot bing bingbot applebot facebook instagram linktree lazada shopee carousell mudah telegram threads tiktok whatsapp whats app chat xiaohongshu youtube maps cloudflare wordpress wix shopify blogger easystore perplexity claude chrome suhen
    west central africa gptbot claudebot perplexitybot searchbot amazonbot petalbot ccbot baiduspider issuers begin end certificate seoxpertsitecheck crawl search program files ipv meta content my ai an every lot www another date
    agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml oslash ugrave uacute ucirc uuml yacute thorn
    accept encoding early hints menu img jpg tel robots allow disallow sitemap sitemaps user agent node image logo icon extended dns error resolution second outside easy agent evil went wrong while account been suspended title true txt xml url same photo picture
    open monday saturday ipoh klang homes under construction completed promosi hari raya rules bank mendidik sesi januari january kelas mooncakes cawangan family vaccination dental sorry stay contact trident
    voucher expired next comes member help get back works promo hosting provider visit future
    flowers studio december check email launching car classes holiday online bina aktiviti then default few maintenance built updated friday days updating price outlet dogs needs ask
    weekly make congratulations upload server windows briefly thank harap private switched akaun digantung bandwidth limit exceeded baucar very too bootstrap template goes here company name vite react slide banner lorem
    software running but added yet turn office hours names become free courtesy net today ini untuk dijual harga quite cool public html folder delete file there address nginx hello usual down three working come weeks see made
    unavailable scheduled minute maaf sedang dinaik taraf currently machines telah owner renew tamat tempoh bantu anda
    has build somebody told any other until ready shops premium may
    dear visitor visitors everyone enterprise cinema film films about cookies phone repair building partners notify terima kasih atas kesabaran tidak lama lagi semua houses what patience minutes first know`),
};

/** Everything in this text that is not on the list. `strict`: a file with Example pages, where single names and the words of the pages count as well. */
export function strangers(source, { strict = false, allowed = ALLOWED } = {}) {
  const out = [];
  const not = (kind, what, list) => { const w = what.trim().toLowerCase(); if (w && !list.has(w) && !list.has(what.trim())) out.push(`${kind}: ${what.trim()}`); };
  // Ranges of letters in a rule (\u4e00-\u9fff) are no text. Then escaped letters become letters, however they are written.
  const text = decode(source.replace(/\\u(?:[0-9a-f]{4}|\{[0-9a-f]+\})-\\u(?:[0-9a-f]{4}|\{[0-9a-f]+\})/gi, ' ')
    .replace(/\\u(?:([0-9a-f]{4})|\{([0-9a-f]{1,6})\})/gi, (all, a, b) => (parseInt(a || b, 16) <= 0x10ffff ? String.fromCodePoint(parseInt(a || b, 16)) : ' ')))
    .replace(/%2f/gi, '/').replace(/%3a/gi, ':').replace(/\\[nrt]/g, ' ');

  // Web addresses: after "//", behind an "@", or with a usual ending. Names of our own values in the code (page.name) are not addresses.
  const host = '((?:[\\p{L}\\p{N}\\p{M}_-]+\\.)+[\\p{L}\\p{N}\\p{M}-]{2,})';
  const seen = new Set();
  for (const m of text.matchAll(new RegExp('(?:https?:)?//(?:www\\.)?' + host, 'giu'))) seen.add(m[1]);
  for (const m of text.matchAll(new RegExp('@' + host, 'giu'))) seen.add(m[1]);
  for (const m of text.matchAll(/(?<![\p{L}\p{N}_$.-])((?:[\p{L}\p{N}\p{M}-]+\.)+(?:com|my|net|org|edu|gov|co|io|shop|store|biz|asia|site|online|sg|cn|dev|xyz|me|tv|us|uk|au|hk|tw))(?![\p{L}\p{N}(])/giu)) seen.add(m[1]);
  for (const m of text.matchAll(/["'`>/]((?:[\p{L}\p{N}-]+\.)+(?:id|page|link|info|name|app|ai))(?![\p{L}\p{N}(])/giu)) seen.add(m[1]);
  const ending = /(^|\.)(example|test|invalid|localhost|local|internal|lan|corp|home|arpa|localdomain|onion|js|mjs|cjs|txt|xml|html|md|json|0x[0-9a-f]+|\d+)$/i; // reserved names nobody can own, and file names
  for (const h of seen) if (!ending.test(h) && !allowed.hosts.has('www.' + h.toLowerCase())) not('web address', h, allowed.hosts);
  for (const m of text.match(/(?<![\d.])\d{1,4}(?:\.\d{1,3}){3}(?![\d.])/g) || []) not('IP address', m, allowed.ips);

  // Numbers: seven digits or more may be a phone number, exactly five a postcode. Dates and IP addresses are neither.
  const plainText = text.replace(/(?<![\d.])\d{1,4}(?:\.\d{1,3}){3}(?![\d.])/g, ' ').replace(/\b20\d\d-\d\d-\d\d(\.\d+)?\b/g, ' ');
  for (const m of plainText.match(/(?:\+|(?<![\p{L}\p{N}.#&]))\d[\d\s().-]{5,18}\d(?![\p{L}\p{N}])/gu) || []) { const d = m.replace(/\D/g, ''); if (d.length >= 7) not('number', d, allowed.numbers); }
  for (const m of plainText.match(/(?<![\p{L}\p{N}.,_#&-])\d{5}(?![\p{L}\p{N}_]|[.,-]\d)/gu) || []) not('five digits', m, allowed.five);
  for (const m of text.match(/\b(?:jalan|jln|lorong|persiaran|lebuh|lot)\b\.?\s+(?:\p{Lu}\p{L}+|\d+[A-Za-z]?\b)|\bNo\.? ?\d+[A-Z]?,/gu) || []) not('street', m, allowed.streets);
  for (const m of text.match(/\b(?:Jalan|Jln|Lorong|Persiaran|Lebuh|Lot|Taman|Kampung|Bandar)\.?\s+[\p{L}\p{N}/-]+/gu) || []) not('street', m, allowed.streets);
  for (const m of text.match(/[\p{L}\p{N}_-]+(?: [\p{L}\p{N}_-]+)?\.(?:jpe?g|png|webp|gif|avif|pdf)\b/giu) || []) { const last = m.split(' ').at(-1); if (!allowed.pictures.has(last.toLowerCase())) not('picture', m, allowed.pictures); }

  // Any writing that is not Latin: Chinese, Tamil, Jawi and all others.
  for (const m of text.match(/(?:(?!\p{Script=Latin})\p{L}[\p{M}\u200c\u200d]*)+/gu) || []) not('text in another writing', m, allowed.writing);

  // Names. In every file: two or more words with a capital next to each other, unless it is how a sentence starts, and anything in front of "Sdn Bhd" and the like.
  const known = (w) => allowed.words.has(w.toLowerCase().replace(/['’]s?$/, ''));
  const latin = text.replace(/\$\{[^}]*\}/g, ' ');
  for (const m of latin.matchAll(/(?<![\p{L}\p{N}_$.])\p{Lu}[\p{L}'’]+(?: (?:& |dan |and |of )?\p{Lu}[\p{L}'’]+)+/gu)) {
    const each = m[0].match(/[\p{L}'’]+/gu).filter((w) => !/^(and|dan|of)$/.test(w));
    if (each.slice(1).some((w) => !known(w) && !/^[A-Z]{2,5}s?$/.test(w)) || (strict && each.some((w) => !known(w) && !/^[A-Z]+$/.test(w) && !START.has(w)))) out.push('name: ' + m[0]);
  }
  for (const m of latin.matchAll(/((?:[\p{L}'’&-]+ ){1,4})(?:sdn\.?|bhd\.?|berhad|enterprise|trading|resources|holdings|plt)\b/giu)) for (const w of m[1].match(/\p{L}{3,}/gu) || []) if (!known(w)) out.push('name: ' + m[0]);
  if (strict) {
    for (const w of new Set(latin.match(/(?<![\p{L}\p{N}_$.])\p{Lu}\p{Ll}{2,}(?![\p{L}\p{N}_(.])/gu) || [])) if (!known(w) && !START.has(w)) out.push('name: ' + w);
    for (const m of latin.matchAll(/<title[^>]*>([^<`]*)|(?:og:site_name|description)\\?["']? content=\\?["']([^"'`]*)|<h1[^>]*>([^<`]*)|\balt=\\?["']([^"'`]*)|<p>([^<`]*)|titleKind\(["'`]([^"'`]*)/giu))
      for (const w of (m.slice(1).find((x) => x !== undefined) || '').match(/\p{Script=Latin}{3,}/gu) || []) if (!known(w) && !PLAIN.has(w.toLowerCase())) out.push('word on an Example page: ' + w);
  }
  return [...new Set(out)];
}
// How sentences and code start in the test file, and little words on the Example pages. No names.
const START = words(`Read Produk Acara Never Other Another Answers Array Awkward Buffer Call Chat Copy Counts Date Every Everything Fix From Function Good Hints Ignore Mail Math Message Most Mum Names Object Only Options Phones Please Since Start Tag Tel Tests There These They Turned Typed
  Unknown Whatever Whatsapp When Worth Pieces Not Nothing Same All Browsers Certificates Drawn Greetings Headings Languages Open Pictures Ways Response Promise Reading Saved Two
  Early Edges New Over Three Titles Words First Add Nor Some Useragent Noindex Disallowed Dissallow Dissalow Disalow Diasllow Disallaw Disalllow Alow`);
const PLAIN = words(`are assert being code com const deepequal equal every how https make ndisallow new nbsp nsitemap number offer park please readpage readrobots repeat replace request say vans web yourwebsite its was has have can all
  since away call here more with from out about into when what blocked slip slips own reader forgives others nothing await acara
  useragent agents disallowed dissallow dissalow disalow diasllow disallaw map`);

const root = new URL('../', import.meta.url);
const FILES = ['src/lib/', 'src/data/', 'scripts/'].flatMap((dir) => readdirSync(new URL(dir, root)).filter((f) => /site-(check|address)/.test(f)).map((f) => dir + f)).filter((f) => f !== 'scripts/' + basename(import.meta.url));

test('the website check\'s files hold only Example names, addresses and numbers', () => {
  assert.ok(FILES.length >= 6 && FILES.includes('scripts/check-site-check.mjs'), 'the files are there: ' + FILES);
  for (const file of FILES) {
    const found = strangers(readFileSync(new URL(file, root), 'utf8') + '\n' + file, { strict: file.includes('check-site-check') });
    assert.deepEqual(found, [], `${file} holds something that is not on the list of Example texts in scripts/${basename(import.meta.url)}. From a real website? Take it out, before any commit.`);
  }
});

// Invented too, and on purpose not on the list: each of these must be stopped, in a strict file and, where it says so, in every file.
test('a name that is not on the list is stopped', () => {
  const line = (t) => `  assert.deepEqual(ids(await page({ title: '<title>${t}</title>' })), []);`;
  for (const [bad, kind] of [
    ['https://not-on-the-list.com.my/menu', 'web address'], ['see not-on-the-list.my for more', 'web address'], ['mail me@not-on-the-list.com', 'web address'], ['https%3A%2F%2Fnot-on-the-list.shop', 'web address'], ['"notlisted.link"', 'web address'], ['http://9.9.9.99/', 'IP address'],
    ['+60 00-1111 1111', 'number'], ['call 001-1111111 today', 'number'], ['wa 60001111111', 'number'], ['00001 Example', 'five digits'], ['Jalan Notlisted 9', 'street'], ['Lot 0001', 'street'], ['notlisted-front.jpg', 'picture'],
    ['坏例子', 'text in another writing'], ['&#22351;&#x4f8b;', 'text in another writing'], ['\\u574f\\u{4f8b}', 'text in another writing'], ['மோசமான எடுத்துக்காட்டு', 'text in another writing'], ['چونتوه بوروق', 'text in another writing'], ['ตัวอย่าง', 'text in another writing'],
    ['the shop Example Notlisted', 'name'], ['notlisted bakery sdn bhd', 'name'],
  ]) {
    for (const strict of [true, false]) assert.ok(strangers(line(bad), { strict }).some((x) => x.startsWith(kind + ':')), `${bad} must be stopped as ${kind}${strict ? '' : ', in every file'}: ${strangers(line(bad), { strict })}`);
  }
  for (const bad of ['Notlisted', 'notlisted bakery', 'NOTLISTED']) assert.notDeepEqual(strangers(line(bad), { strict: true }), [], bad);
  for (const good of ['Example Bakery Sdn Bhd', '示例面包店', '03-0000 0000', '+60 00-0000 0000', 'https://www.example-bakery.com.my/', 'Fresh Bread and Birthday Cakes']) assert.deepEqual(strangers(line(good), { strict: true }), [], good);
});
