import { describe, expect, it } from "vitest";
import { assessCatalyst, type NewsInput } from "./mover-catalyst";

const time=Date.parse("2026-12-21T21:00:00Z")/1000;
const gm={symbol:"GM",aliases:["general motors"]};
const v={symbol:"VST",aliases:["vistra","vistra corp"]};
const article=(headline:string,source:string,url:string,summary="",datetime=time-hrs):NewsInput=>({headline,source,url,summary,datetime});
const hrs=3600;
describe("mover event-specific evidence",()=>{
 it("does not confuse a GM analyst earnings forecast with reported earnings",()=>{
  const report=article("GM stock gains after Goldman Sachs raises earnings forecast","Reuters","https://www.reuters.com/business/gm-forecast","Goldman Sachs analysts raised GM earnings estimates for 2027.");
  const earnings=article("General Motors shares climb following quarterly earnings beat","CNBC","https://www.cnbc.com/gm-earnings");
  const result=assessCatalyst([report,earnings],time,"up",gm);
  expect(result.sourceCount).toBe(1);
  expect(result.evidenceLevel).toBe("single-source");
  expect(assessCatalyst([report],time,"up",gm).theme).toBe("Higher analyst earnings forecast");
  expect(assessCatalyst([earnings],time,"up",gm).theme).toBe("Earnings or financial results");
 });
 it("recognizes the actual GM forecast story and removes unrelated contrast clauses",()=>{
  const gmStory=article("General Motors Soars 6% as Goldman Sachs Favors GM, Sees 20% Auto Profit Jump in 2027","Yahoo","https://finance.yahoo.com/news/gm");
  expect(assessCatalyst([gmStory],time,"up",gm).theme).toBe("Higher analyst earnings forecast");
  const vstStory=article("Vistra shares rise after a deal with Amazon, yet a popular utilities fund barely budged","Yahoo","https://finance.yahoo.com/news/vst");
  expect(assessCatalyst([vstStory],time,"up",v).explanation).not.toContain("utilities fund");
 });
 it("treats a published earnings beat versus estimates as actual results",()=>{
  const n=article("GM shares rally after earnings beat analyst estimates","Reuters","https://www.reuters.com/gm-result");
  expect(assessCatalyst([n],time,"up",gm).theme).toBe("Earnings or financial results");
 });
 it("uses summary details to corroborate the same Vistra Meta agreement, not other deals",()=>{
  const first=article("Vistra shares jump after power deal with Meta","Reuters","https://www.reuters.com/vistra-meta","Vistra announced a 20-year power purchase agreement with Meta for nuclear generation.");
  const second=article("Vistra stock rises after long-term supply partnership","CNBC","https://www.cnbc.com/vistra-meta","Meta and Vistra announced a power purchase agreement for 20 years.");
  const notSame=article("Vistra shares surge after contract with Microsoft","Bloomberg","https://www.bloomberg.com/vistra-msft","Vistra signed a power contract with Microsoft.");
  const r=assessCatalyst([first,second,notSame],time,"up",v);
  expect(r.evidenceLevel).toBe("corroborated-reporting");
  expect(r.sourceCount).toBe(2);
  expect(r.stories.map(s=>s.source)).not.toContain("Bloomberg");
  expect(r.explanation).toMatch(/Meta|partnership/i);
 });
 it("deduplicates syndicated Reuters copies and same-host unknown publishers",()=>{
  const first=article("Vistra shares jump after power deal with Meta","Reuters","https://www.reuters.com/vistra");
  const copy=article("Vistra shares jump after power deal with Meta","Yahoo Finance","https://finance.yahoo.com/news/vistra-copy","(Reuters) - Vistra shares jump after power deal with Meta.");
  expect(assessCatalyst([first,copy],time,"up",v).evidenceLevel).toBe("single-source");
  const sameHost1=article("Vistra shares climb after power contract with Meta","Publisher One","https://example.com/1");
  const sameHost2=article("Vistra rallies following Meta partnership announcement","Publisher Two","https://example.com/2");
  expect(assessCatalyst([sameHost1,sameHost2],time,"up",v).sourceCount).toBe(1);
 });
 it("uses specific primary disclosure, not a coincident generic filing, to confirm a contract",()=>{
  const report=article("Vistra stock gains after power deal with Meta","Reuters","https://www.reuters.com/vistra-meta");
  const other:NewsInput={...article("Vistra · SEC Form 8-K","SEC EDGAR","https://www.sec.gov/Archives/edgar/data/1/file.htm","The company entered into a supply contract with Microsoft."),provider:"sec",filingItems:"1.01"};
  const confirmed:NewsInput={...other,url:"https://www.sec.gov/Archives/edgar/data/1/file2.htm",summary:"Vistra announced long-term power purchase agreements with Meta."};
  expect(assessCatalyst([report,other],time,"up",v).evidenceLevel).toBe("single-source");
  const r=assessCatalyst([report,confirmed],time,"up",v);
  expect(r.evidenceLevel).toBe("confirmed-event");
  expect(r.stories.some(s=>s.url===confirmed.url&&s.evidenceType==="sec-filing")).toBe(true);
 });
 it("matches the Dec 21 Vistra–Amazon feasibility agreements to a specific issuer disclosure",()=>{
  // Public Associated Press report and issuer's 8-K exhibit summary, Dec 21 2026.
  const ap=article("U.S. stocks advance","Associated Press","https://apnews.com/article/b38ea75d49b6660d3d5aabbbf79791b2","Vistra climbed 6.5% after saying it's studying whether to add nuclear power production at its plant in Shippingport, Pennsylvania, whose electricity could go to Amazon.");
  const primary=article("Vistra announces commercial agreements with Amazon and X-energy","Vistra","https://investor.vistracorp.com/sec-filings/all-sec-filings/content/0001140361-26-048913/0001140361-26-048913.pdf","Vistra, Amazon and X-energy today announced commercial agreements to begin the feasibility determination for development of new advanced nuclear energy at Beaver Valley Nuclear Power Plant in Shippingport, Pennsylvania.");
  const verified=assessCatalyst([ap,primary],time,"up",{...v,officialDomains:["vistracorp.com"]});
  expect(verified.evidenceLevel).toBe("confirmed-event");
  expect(verified.explanation).toContain("studying");
  expect(verified.stories.some(s=>s.evidenceType==="company-announcement")).toBe(true);
  expect(assessCatalyst([ap,{...primary,url:"https://vistracorp.com.example.com/release"}],time,"up",{...v,officialDomains:["vistracorp.com"]}).evidenceLevel).toBe("single-source");
 });
 it("ignores unrelated company moves, future releases, opposite directions and unlinked filing",()=>{
  const bad=article("Tesla stock jumps after Vistra contract with Meta","Reuters","https://www.reuters.com/tesla");
  const future=article("Vistra shares jump ahead of next week's earnings report","CNBC","https://www.cnbc.com/vistra");
  const opposite=article("Vistra shares drop after deal with Meta","Reuters","https://www.reuters.com/vistra");
  const late=article("Vistra shares jump after deal with Meta","Reuters","https://www.reuters.com/late","",time+7200);
  expect(assessCatalyst([bad,future,opposite,late],time,"up",v).evidenceLevel).toBe("insufficient");
 });
});
