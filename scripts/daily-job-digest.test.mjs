import test from "node:test";
import assert from "node:assert/strict";
import { classifyJob, descriptionText } from "./daily-job-filter.mjs";
import { scanAllLiveJobs } from "./daily-job-scan.mjs";

const base={id:1,company:"Example",source:"greenhouse",title:"Software Engineer",location:"Bengaluru, India",url:"https://example.com/jobs/1"};
const classify=(description,more={})=>classifyJob({...base,description,...more});
test("late experience requirement is read (Stripe)",()=>{
  assert.equal(classify("Welcome to our company. ".repeat(30)+"\nMinimum requirements\n8+ years of experience designing APIs").reason,"required-experience");
});
test("range minimum must be zero including early-career jobs",()=>{
  assert.equal(classify("You have 1–2 years of professional software engineering experience.",{title:"Software Engineer, Backend (Early Careers)"}).accepted,false);
  assert.equal(classify("Required qualifications\n0–2 years of relevant experience.").accepted,true);
  assert.equal(classify("Required: 1+ years experience.").accepted,false);
  assert.equal(classify("Requires two years of software experience.").accepted,false);
});
test("explicit graduation cohort, unrelated years, preferred and mandatory requirements",()=>{
  assert.equal(classify("Graduating in 2027. No prior experience required.").list,"2027");
  assert.equal(classify("The roadmap for 2027 is exciting. 3 years of experience required.").accepted,false);
  assert.equal(classify("Graduates of the class of 2026 only. Freshers welcome.").reason,"different-graduation-cohort");
  assert.equal(classify("2027 graduates welcome.\nPreferred qualifications\n2 years of industry experience.").list,"2027");
  assert.equal(classify("2027 graduates welcome.\nPreferred qualifications\n2 years of industry experience.\nRequired qualifications\n3 years of work experience.").accepted,false);
});
test("unknown experience, non-India and internship are not certified",()=>{
  assert.equal(classify("Familiarity with APIs.").reason,"zero-experience-not-evidenced");
  assert.equal(classify("Entry-level role. Familiarity with APIs.").accepted,false);
  assert.equal(classify("Fresh graduates welcome.",{location:"Remote"}).accepted,false);
  assert.equal(classify("Fresh graduates welcome.",{location:"",additionalLocations:[]}).accepted,false);
  assert.equal(classify("Fresh graduates welcome.",{employmentType:"Contract"}).accepted,false);
  assert.equal(classify("Fresh graduates welcome.",{title:"Software Engineer II"}).accepted,false);
  assert.equal(classify("Fresh graduates welcome.",{title:"Member of Technical Staff"}).accepted,true);
});
test("decode HTML and preserve bullet separation",()=>{
  const html="&lt;h3&gt;Requirements&lt;/h3&gt;&lt;ul&gt;&lt;li&gt;Fresh graduates welcome&lt;/li&gt;&lt;li&gt;3–4 years working in C++&lt;/li&gt;&lt;/ul&gt;";
  assert.match(descriptionText(html),/welcome\s+3–4/);
  assert.equal(classify(html).accepted,false);
});
test("only published inventory returned; no anchors and failures counted",async()=>{
  const result=await scanAllLiveJobs({
    portals:{greenhouse:[{name:"Graviton",slug:"graviton"},{name:"Stripe",slug:"stripe"},{name:"Fresh",slug:"fresh"}],lever:[{name:"ION",slug:"ion"}],ashby:[{name:"Hidden",slug:"hidden"}]},
    fetcher:async url=>{
      if(url.includes("graviton")) return {ok:true,json:async()=>({jobs:[]})};
      if(url.includes("stripe")) return {ok:true,json:async()=>({jobs:[{id:2,title:"Software Engineer",location:{name:"India"},content:"hello ".repeat(100)+"8 years of experience required."}]})};
      if(url.includes("fresh")) return {ok:true,json:async()=>({jobs:[{id:3,title:"Graduate Software Engineer",location:{name:"India"},content:"Class of 2027, full-time graduate opportunities."}]})};
      if(url.includes("ion")) return {ok:false,status:503};
      return {ok:true,json:async()=>({jobs:[{id:"x",title:"Graduate Software Engineer",location:"India",descriptionPlain:"2027 graduate program",isListed:false}]})};
    },
    log:()=>{}
  });
  assert.deepEqual(result.list2027Jobs.map(j=>j.company),["Fresh"]);
  assert.equal(result.list0ExpJobs.length,0);
  assert.equal(result.stats.succeeded,4);
  assert.equal(result.stats.failed,1);
});

test("graduate department plus 2027 intake title supports ION without a hard-coded vacancy",()=>{
  assert.equal(classify("Develop software for enterprise clients.",{title:"Software Developer, 2027 Leadership Development Program",department:"Graduates"}).list,"2027");
  assert.equal(classify("Develop software for enterprise clients.",{title:"Software Developer, 2027 Product Initiative",department:"Engineering"}).accepted,false);
  assert.equal(classify("Required: 1+ year of experience.",{title:"Software Developer, 2027 Leadership Development Program",department:"Graduates"}).accepted,false);
});

test("company-wide graduate boilerplate does not certify an experienced camera role",()=>{
  assert.equal(classify("Our team consists of individuals with varying levels of experience and backgrounds, from new graduates to domain experts.\nWe are seeking an experienced Camera Systems Software Engineer to own camera integration.\nPreferred Qualifications\n5+ years of hands-on experience.").accepted,false);
  assert.equal(classify("Our team consists of individuals with varying experience, from new graduates to domain experts.\nDesign software.").accepted,false);
});
