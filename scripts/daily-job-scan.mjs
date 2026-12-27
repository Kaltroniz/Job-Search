import fs from "node:fs";
import yaml from "js-yaml";
import { classifyJob } from "./daily-job-filter.mjs";

export function loadPortals(root) {
  const result = yaml.load(fs.readFileSync(new URL("../portals/india.yml", import.meta.url), "utf8"));
  return Object.fromEntries(["greenhouse","lever","ashby"].map(source => [source, (result[source] || []).filter(x=>x.slug && x.name)]));
}

const validUrl = value => { try { return new URL(value).protocol === "https:"; } catch { return false; } };
const clean = v => typeof v === "string" ? v : "";
const adapters = {
  greenhouse: {
    endpoint: co => "https://boards-api.greenhouse.io/v1/boards/" + encodeURIComponent(co.slug) + "/jobs?content=true",
    postings: body => body.jobs,
    adapt: (j,co) => ({id:j.id, title:j.title, location:j.location?.name, additionalLocations:(j.offices || []).map(o=>o.location || "").filter(Boolean), description:j.content, url:j.absolute_url || "https://job-boards.greenhouse.io/"+co.slug+"/jobs/"+j.id, employmentType:j.employment_type || "", department:(j.departments || []).map(d=>d.name).join(" | ")})
  },
  lever: {
    endpoint: co => "https://api.lever.co/v0/postings/" + encodeURIComponent(co.slug) + "?mode=json",
    postings: body => body,
    adapt: (j,co) => ({id:j.id,title:j.text, location:j.categories?.location,additionalLocations:j.categories?.allLocations || [], description:[j.descriptionPlain || j.description || "", ...(j.lists || []).map(x=>[x.text,x.content].filter(Boolean).join("\n")),j.additionalPlain || j.additional || ""].join("\n"), url:j.hostedUrl || j.applyUrl || "https://jobs.lever.co/"+co.slug+"/"+j.id, employmentType:j.categories?.commitment || "", department:j.categories?.department || ""})
  },
  ashby: {
    endpoint: co => "https://api.ashbyhq.com/posting-api/job-board/" + encodeURIComponent(co.slug),
    postings: body => body.jobs,
    adapt: (j,co) => ({id:j.id,title:j.title,location:j.location || j.locationName,additionalLocations:[...(j.secondaryLocations || []).map(l=>typeof l==="string"?l:l.location || l.locationName || l.address?.postalAddress?.addressCountry),j.address?.postalAddress?.addressCountry].filter(Boolean),description:j.descriptionPlain || j.descriptionHtml,url:j.jobUrl || j.applyUrl || "https://jobs.ashbyhq.com/"+co.slug+"/"+j.id,employmentType:j.employmentType, department:j.department || j.team || "", listed:j.isListed !== false})
  }
};

export async function scanAllLiveJobs({portals, fetcher=fetch, log=console.log, timeout=12000, batchSize=12} = {}) {
  const list2027Jobs=[], list0ExpJobs=[], seen=new Set(), reasons={};
  const stats={attempted:0,succeeded:0,failed:0,postings:0,failures:[]};
  const queue=Object.entries(adapters).flatMap(([source,adapter]) => (portals[source] || []).map(co=>({source,adapter,co})));
  stats.attempted=queue.length;
  log("Scanning "+queue.length+" configured employer ATS boards...");
  for(let i=0;i<queue.length;i+=batchSize) {
    await Promise.all(queue.slice(i,i+batchSize).map(async ({source,adapter,co})=>{
      try {
        const response=await fetcher(adapter.endpoint(co),{headers:{"Accept":"application/json","User-Agent":"career-ops-india/1.2"},signal:AbortSignal.timeout(timeout)});
        if(!response.ok) throw new Error("HTTP "+response.status);
        const postings=adapter.postings(await response.json());
        if(!Array.isArray(postings)) throw new Error("Invalid ATS response");
        stats.succeeded++;
        stats.postings+=postings.length;
        for(const j of postings) {
          if(!j || !j.id) continue;
          try {
            const raw=adapter.adapt(j,co);
            if(raw.listed===false || !validUrl(raw.url)) continue;
            const key=source+":"+co.slug+":"+raw.id;
            if(seen.has(key)) continue;
            seen.add(key);
            const result=classifyJob({...raw,source,company:co.name});
            if(!result.accepted) { reasons[result.reason]=(reasons[result.reason] || 0)+1; continue; }
            (result.list==="2027"?list2027Jobs:list0ExpJobs).push(result.job);
          } catch { reasons["invalid-posting"]=(reasons["invalid-posting"]||0)+1; }
        }
      } catch(e) {
        stats.failed++;
        stats.failures.push({source,company:co.name,error:clean(e.message) || "ATS request failed"});
      }
    }));
  }
  const byCompany=(a,b)=>a.company.localeCompare(b.company)||a.role.localeCompare(b.role)||a.url.localeCompare(b.url);
  list2027Jobs.sort(byCompany); list0ExpJobs.sort(byCompany);
  return {list2027Jobs,list0ExpJobs,stats,reasons};
}
