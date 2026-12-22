import {describe,it,expect} from "vitest";
import {selectMovers,selectFilings,exhibitHref,selectIssuerReleases,mergePrimary,stripHtml} from "../../supabase/functions/_shared/catalyst-source";
const t=Date.parse("2026-12-21T21:00:00Z")/1000;
describe("scheduled primary-source evidence",()=>{
 it("selects same-session top gainers and losers, not stale or KOSPI quotes",()=>{
  const a=[{searchSymbol:"VST",changePct:6,marketTime:t},{searchSymbol:"GM",changePct:7,marketTime:t},{searchSymbol:"HAS",changePct:-5,marketTime:t},{searchSymbol:"OLD",changePct:30,marketTime:t-86400},{searchSymbol:"123.KS",changePct:80,marketTime:t}];
  expect(selectMovers([{children:a}],t*1000).map(m=>m.searchSymbol)).toEqual(["GM","VST","HAS"]);
 });
 it("only considers recent relevant SEC forms, not future filings or unrelated forms",()=>{
  const entries={accessionNumber:["0001140361-26-048913","0001140361-26-048914","0001140361-26-048915"],acceptanceDateTime:["2026-12-21T12:00:00Z","2026-12-21T11:00:00Z","2026-12-22T12:00:00Z"],primaryDocument:["filing.htm","other.htm","future.htm"],form:["8-K","4","8-K"],items:["1.01","", "1.01"]};
  const rows=selectFilings(1692819,entries,t);
  expect(rows).toHaveLength(1);expect(rows[0].url).toContain("000114036126048913");
  expect(exhibitHref('<a href="ef20088225_ex99-1.htm">Release</a>',rows[0].base)).toContain("ef20088225_ex99-1.htm");
 });
 it("recognizes official issuer RSS links only",()=>{
  const item=(url:string)=>`<item><title><![CDATA[Vistra announces agreement]]></title><link>${url}</link><pubDate>Mon, 21 Dec 2026 05:00:00 -0500</pubDate></item>`;
  const good="https://investor.vistracorp.com/news-events/news-releases/detail/348/vistra-amazon";
  expect(selectIssuerReleases("VST",item(good)+item("https://investor.vistracorp.com.example.org/news-events/news-releases/detail/1"),t)).toMatchObject([{url:good}]);
 });
 it("retains valid confirmed evidence through a failed refresh but discards old/future documents",()=>{
  const a={headline:"Vistra 8-K",source:"SEC EDGAR",url:"https://www.sec.gov/filing",datetime:t-3600,summary:"<p>Agreement</p>",provider:"sec" as const};
  expect(mergePrimary([a],[],t)).toEqual([a]);
  expect(mergePrimary([{...a,datetime:t-73*3600},{...a,datetime:t+100}],[],t)).toEqual([]);
  expect(stripHtml("<script>bad()</script><p>Agreement</p>")).toBe("Agreement");
 });
});
