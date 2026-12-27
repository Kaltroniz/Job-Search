import { parse } from "node-html-parser";

const SDE = /\b(?:software (?:development )?engineer(?:ing)?|software developer|sde|backend (?:engineer|developer)|back.end (?:engineer|developer)|frontend (?:engineer|developer)|front.end (?:engineer|developer)|full[ -]?stack (?:engineer|developer)|member of technical staff|mts|graduate (?:software|developer)|associate software|application (?:engineer|developer)|developer i|engineer i)\b/i;
const SENIOR = /\b(?:senior|sr\.?|staff|principal|lead|architect|manager|director|vp|head|ii|iii|iv|v|[2-9]|mid[ -]level)\b/i;
// Staff in the conventional "Member of Technical Staff" title is not a seniority signal.
const NOT_FULLTIME = /\b(?:intern(?:ship)?|co[ -]?op|apprentice(?:ship)?|contract(?:or)?|part[ -]?time|temporary|freelance)\b/i;
const INDIA = /\b(?:india|bangalore|bengaluru|gurgaon|gurugram|noida|pune|hyderabad|mumbai|delhi|chennai|ropar|kolkata|ahmedabad|gandhinagar|kochi|cochin|thiruvananthapuram|trivandrum|indore|jaipur|chandigarh|mohali|bhubaneswar|coimbatore|mysore|mysuru|nagpur|surat|vadodara|visakhapatnam)\b/i;
const DEGREE = /\b(?:graduat\w*|class of|batch(?: of)?|cohort|university hire|campus hire|passout|pass[ -]out)\b/i;
const ZERO = /\b(?:no (?:prior |professional |work |industry )?experience (?:is )?(?:required|necessary|needed)|(?:no|zero) (?:prior |professional |work |industry )?experience required|zero[ -](?:years?|experience)|0\s*(?:[-–—−]\s*\d+\s*)?(?:years?|yrs?|yoe)\b|fresh(?:er|ers| graduates?)\b|new[ -]grad(?:uate)?s?\b|(?:recent|university|college) graduates?\b|graduate (?:software|developer|engineer|program|programme|hire|trainee|role|position))\b/i;
const GRAD_TITLE = /\b(?:graduate|new[ -]grad(?:uate)?|university hire|campus hire|fresher)\b/i;
const NUM = String.raw`(?:\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|twelve)`;
const RANGE = String.raw`(?:\s*(?:[-–—−]|to|or)\s*\d{1,2})?`;
const YEARS = String.raw`(?:years?|yrs?|yoe)`;
const NUMBERS = {one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,twelve:12};
const EXPERIENCE = new RegExp(String.raw`\b(${NUM})${RANGE}\s*\+?\s*(?:${YEARS}|months?)\b(?:\s*(?:of\s+)?(?:relevant\s+|hands.on\s+|professional\s+|industry\s+|work\s+|commercial\s+|software(?: engineering)?\s+|programming\s+|development\s+|practical\s+|technical\s+|production\s+|related\s+){0,4}(?:experience|working|building|developing))?`, "gi");
const OPTIONAL = /\b(?:preferred|nice to have|a plus|bonus|advantage(?:ous)?|desirable|not required|not mandatory|ideally)\b/i;
const MANDATORY = /\b(?:required|minimum|must|at least|mandatory|essential|qualifications)\b/i;
const EXPERIENCE_CONTEXT = /\b(?:experience|yoe|working|building|developing|qualification|minimum|at least|must have|years in|years with|years of)\b/i;

export function descriptionText(raw = "") {
  let s = String(raw);
  // Greenhouse sometimes serializes a complete HTML document as encoded entities.
  if (!/<[a-z][^>]*>/i.test(s) && /&lt;[a-z]/i.test(s)) s = parse(s).text;
  s = s.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(?:li|p|div|h[1-6]|ul|ol|tr|section|blockquote)>/gi, "\n");
  return parse(s).text.replace(/\u00a0/g, " ").replace(/[ \t]+/g, " ").trim();
}

function yearEvidence(title, description, year) {
  const y = String(year);
  const t = title.toLowerCase();
  const matching = new RegExp(String.raw`\b${y}\b`);
  if (matching.test(t) && DEGREE.test(t)) return true;
  // A named year is not inherently a graduation year (e.g. roadmaps or benefits).
  return description.split(/[\n.!?;]+/).some(line => {
    if (!matching.test(line) || !DEGREE.test(line)) return false;
    const contextual = new RegExp(String.raw`(?:graduat\w*|class of|batch(?: of)?|cohort|pass[ -]?out|complet\w* (?:your|a|the) degree)[^.!?;\n]{0,65}\b${y}\b|\b${y}\b[^.!?;\n]{0,45}(?:graduat\w*|batch|cohort|pass[ -]?out)`, "i");
    return contextual.test(line) && !/\b(?:founded|roadmap|product launch|revenue target)\b/i.test(line);
  });
}

function mandatoryExperience(description) {
  let optionalSection = false;
  for (const line of description.split(/\n+/)) {
    const clean = line.trim();
    if (!clean) continue;
    if (/^(?:preferred (?:qualifications|skills|experience)|nice to have|bonus points|desirable|what(?:'s| is) a plus|optional(?: qualifications| skills)?)\s*[:.]?$/i.test(clean)) { optionalSection = true; continue; }
    if (/^(?:minimum|required|basic|essential) (?:qualifications|skills|requirements)|^(?:requirements|qualifications|about you|what you(?:'ll| will) need)\s*:?\s*$/i.test(clean)) optionalSection = false;
    if (/^(?:benefits|what we offer|about us|about the company|responsibilities)\s*:?\s*$/i.test(clean)) optionalSection = false;
    // Split lines into clauses to avoid a "preferred" unrelated to another requirement.
    for (const clause of clean.split(/;\s*|(?<=[.!?])\s+(?=[A-Z])/)) {
      for (const m of clause.matchAll(EXPERIENCE)) {
        const min = NUMBERS[m[1].toLowerCase()] ?? Number(m[1]);
        if (!min) continue;
        const nearby = clause.slice(Math.max(0,m.index-55),m.index+m[0].length+70);
        if (!EXPERIENCE_CONTEXT.test(nearby)) continue;
        const isOptional = (OPTIONAL.test(nearby) || optionalSection) && !MANDATORY.test(nearby.replace(/not required|not mandatory/gi, ""));
        if (isOptional) continue;
        // "up to 2 years" and "less than 1 year" permit zero.
        const before = clause.slice(Math.max(0,m.index-30), m.index);
        if (/\b(?:up to|less than|at most|under|maximum of)\s*$/i.test(before)) continue;
        return m[0].trim();
      }
    }
  }
  return null;
}

function graduationConflict(title, description, year) {
  const lines = [title, ...description.split(/[\n.!?;]+/)];
  return lines.some(line => {
    if (!DEGREE.test(line) || yearEvidence("", line, year)) return false;
    const otherYears = [...line.matchAll(/\b20[2-4]\d\b/g)].map(m => Number(m[0]));
    const targetPattern = /(?:graduat\w*|class of|batch(?: of)?|cohort|pass[ -]?out)\s*(?:(?:in|of|by|between|from|expected|year)\s+)*(?:[a-z]{3,9}\s+)?20[2-4]\d\b|\b20[2-4]\d\s*(?:graduat\w*|batch|cohort|pass[ -]?out)/i;
    return otherYears.length > 0 && targetPattern.test(line) && !/\b(?:after|or later|onwards|onward|on or after|since)\b/i.test(line);
  });
}

export function classifyJob(job, year = 2027) {
  const title = String(job.title || "").trim();
  const description = descriptionText(job.description);
  const location = [job.location, ...(job.additionalLocations || [])].filter(Boolean).join(" | ");
  if (!title || !description || !job.url || !/^https:\/\//i.test(job.url)) return { accepted:false, reason:"missing-data" };
  if (!INDIA.test(location)) return { accepted:false, reason:"unverified-india-location" };
  if (!SDE.test(title) || SENIOR.test(title.replace(/member of technical staff/i, "MTS"))) return { accepted:false, reason:"role-or-seniority" };
  if (NOT_FULLTIME.test(title) || NOT_FULLTIME.test(job.employmentType || "") || /\b(?:this (?:role|position|opportunity) is (?:an? )?(?:internship|contract|part-time)|employment type\s*:\s*(?:internship|contract|part-time))\b/i.test(description)) return { accepted:false, reason:"not-full-time" };
  if (/\b(?:seeking|looking for|hiring|need|recruiting)\s+(?:an?\s+)?(?:highly\s+)?experienced\s+(?:[\w-]+\s+){0,5}(?:engineer|developer|programmer)\b/i.test(description)) return { accepted:false, reason:"experienced-role" };
  const minExp = mandatoryExperience(description);
  if (minExp) return { accepted:false, reason:"required-experience", evidence:minExp };
  const graduateDepartment = /\b(?:graduates?|new grads?|university recruiting|campus recruiting)\b/i.test(job.department || "");
  const is2027 = yearEvidence(title, description, year) || (graduateDepartment && new RegExp("\\b"+year+"\\b").test(title) && /\b(?:development program|graduate|new[ -]grad|university|campus|cohort)\b/i.test(title));
  if (graduationConflict(title, description, year) && !is2027) return { accepted:false, reason:"different-graduation-cohort" };
  // A clearly identified graduate intake is positive evidence. A generic SDE title alone is not.
  const explicitZero = description.split(/\n+/).some(line => ZERO.test(line) && !/\b(?:our team (?:consists|comprises)|ranging from|varying levels of experience|from new graduates to|team includes)\b/i.test(line));
  const eligible = is2027 || graduateDepartment || GRAD_TITLE.test(title) || explicitZero || ZERO.test(title);
  if (!eligible) return { accepted:false, reason:"zero-experience-not-evidenced" };
  return {
    accepted:true, list:is2027 ? "2027" : "zero",
    job: {
      company:job.company, role:title, status:"LIVE — listed on employer ATS",
      salary:job.salary || "Not disclosed", location,
      experience:is2027 ? "2027 graduate intake; no mandatory prior experience found" : "Fresher / entry-level evidence; confirm start date and graduation eligibility",
      tags:[is2027 ? "2027 Batch" : "Entry-level", job.source.toUpperCase()],
      url:job.url, description:description.slice(0, 380) + (description.length > 380 ? "…" : "")
    }
  };
}
