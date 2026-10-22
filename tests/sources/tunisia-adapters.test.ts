import { describe, expect, it } from "vitest";
import { keejob, mapKeejobLine, parseKeejobMarkdown } from "@/lib/sources/keejob";
import { parseTanitjobsPage, tanitjobs } from "@/lib/sources/tanitjobs";
import { tunisietravail } from "@/lib/sources/tunisietravail";
import { fakeContext } from "../helpers";

const query = { titles: ["Analyste Fonctionnel"], skills: ["SQL"] };

// Shapes as served on 2026-10-22.
const keejobList = `# Keejob : offres d'emploi actives en Tunisie

> 2 offres actives au 2026-10-22, des plus récentes aux plus anciennes.

- [Analyste Fonctionnel (H/F)](https://www.keejob.com/offres-emploi/248909/analyste-fonctionnel-hf.md): ROSE BLANCHE GROUP · Sousse Ville, Sousse, Tunisie · CDI, SIVP · Télétravail · publiée le 2026-10-22
- [Serveur](https://www.keejob.com/offres-emploi/248817/serveur.md): MÖVENPICK HÔTEL DU LAC TUNIS · Tunis, Tunisie · CDI · Sur site · publiée le 2026-10-21
- not an offer
`;

const keejobMd = `# Analyste Fonctionnel (H/F)

- **Entreprise** : [ROSE BLANCHE GROUP](https://www.keejob.com/offres-emploi/entreprises/12393/recrutement-rhg/)
- **Métiers** : Analyste, Ingénieur Informatique, Ingénieur Informatique

## Description

**Votre Mission :**

Analyser les besoins métiers.


  * Bac+5 en Informatique.
`;

describe("Keejob", () => {
  it("reads the offer line: company, place, contracts, work mode and date", () => {
    expect(mapKeejobLine(keejobList.split("\n")[4])).toMatchObject({
      externalId: "248909",
      title: "Analyste Fonctionnel (H/F)",
      company: "ROSE BLANCHE GROUP",
      location: "Sousse Ville, Sousse, Tunisie",
      url: "https://www.keejob.com/offres-emploi/248909/analyste-fonctionnel-hf/",
      jobTypes: ["CDI", "SIVP"],
      remoteHint: true,
    });
    expect(mapKeejobLine("- [x](https://example.com/1.md): y")).toBeNull();
  });

  it("reads the description and job families from the Markdown page", () => {
    expect(parseKeejobMarkdown(keejobMd)).toEqual({
      description: "Votre Mission :\n\nAnalyser les besoins métiers.\n\n  * Bac+5 en Informatique.",
      tags: ["Analyste", "Ingénieur Informatique"],
    });
  });

  it("fetches descriptions only for offers that match the profile", async () => {
    const { ctx, requests } = fakeContext({
      "https://www.keejob.com/llms-full.txt": keejobList,
      "https://www.keejob.com/offres-emploi/248909/analyste-fonctionnel-hf.md": keejobMd,
    });
    const jobs = await keejob.fetchJobs(query, ctx);
    expect(jobs).toHaveLength(2);
    expect(requests).toHaveLength(2);
    expect(jobs[0].tags).toEqual(["Analyste", "Ingénieur Informatique"]);
    expect(jobs[1]).toMatchObject({ description: "", remoteHint: false, postedAt: new Date("2026-10-21") });
  });
});

const card = (id: number, title: string, extra = "") => `<div class="sj-job-card" id="${id}">
    <div class="sj-card-content">
        <div class="sj-card-title">
            <a href="https://www.tanitjobs.com/job/${id}/slug/">
                ${title}
            </a>
        </div>
        <div class="sj-card-company">
            <a href="https://www.tanitjobs.com/job/${id}/slug/">
                Smart Conseil
            </a>
                            <span class="sj-sep">&middot;</span>
                Cité El Ghazala, Tunis, Tunisie
                    </div>
        <div class="sj-card-desc">
             À propos de SMART Conseil &amp; plus...
        </div>
        <div class="sj-card-tags">
            <span class="sj-card-tag sj-loc">Cité El Ghazala, Tunis, Tunisie</span>
            ${extra}
            <span class="sj-card-tag sj-type">CDI</span>
        </div>
    </div>
    <div class="sj-card-right">
        <span class="sj-card-date">
            25/09/2026        </span>
    </div>
</div>`;

describe("Tanitjobs", () => {
  it("reads every job card on the search page", () => {
    const html = `<html>${card(1, "Analyste Fonctionnel", '<span class="sj-card-tag sj-worktype">Hybride</span>')}${card(2, "Dev")}<div class="sj-pagination"></div>`;
    const jobs = parseTanitjobsPage(html);
    expect(jobs).toHaveLength(2);
    expect(jobs[0]).toMatchObject({
      externalId: "1",
      title: "Analyste Fonctionnel",
      company: "Smart Conseil",
      location: "Cité El Ghazala, Tunis, Tunisie",
      description: "À propos de SMART Conseil & plus...",
      url: "https://www.tanitjobs.com/job/1/slug/",
      jobTypes: ["CDI"],
      remoteHint: null,
      postedAt: new Date("2026-09-25T00:00:00Z"),
    });
  });

  it("searches each title and fails loudly when the page has changed", async () => {
    const url = "https://www.tanitjobs.com/jobs/?keywords=Analyste%20Fonctionnel";
    const { ctx } = fakeContext({ [url]: `${card(1, "Analyste Fonctionnel")}<div class="sj-pagination"></div>` });
    expect(await tanitjobs.fetchJobs(query, ctx)).toHaveLength(1);
    const broken = fakeContext({ [url]: "<html>Maintenance</html>" });
    await expect(tanitjobs.fetchJobs(query, broken.ctx)).rejects.toThrow(/unexpected format/);
  });
});

describe("Tunisie Travail", () => {
  it("splits 'Company recrute Title' and takes the place from the categories", async () => {
    const categories = [
      { id: 1, name: "Offres d'emploi et recrutement", parent: 0 },
      { id: 132, name: "Administrative", parent: 1 },
      { id: 1069508, name: "Pays", parent: 1 },
      { id: 1069509, name: "Tunisie", parent: 1069508 },
      { id: 1069510, name: "Ariana", parent: 1069509 },
      { id: 1078028, name: "Canada", parent: 1069508 },
    ];
    const { ctx } = fakeContext({
      "https://www.tunisietravail.net/wp-json/wp/v2/categories?per_page=100&page=1&_fields=id,name,parent": categories,
      "https://www.tunisietravail.net/wp-json/wp/v2/posts?search=Analyste%20Fonctionnel&orderby=date&per_page=30&_fields=id,date_gmt,link,title,content,categories": [
        {
          id: 10,
          date_gmt: "2026-10-11T05:00:50",
          link: "https://www.tunisietravail.net/a-10/",
          title: { rendered: "Xtensus Tunisie recrute un Analyste Fonctionnel &#8211; H/F" },
          content: { rendered: "<p>Missions</p>" },
          categories: [132, 1069510, 1, 1069508, 1069509],
        },
        { id: 11, link: "https://www.tunisietravail.net/b-11/", title: { rendered: "Canada recrute des Analystes" }, content: { rendered: "" }, categories: [1078028, 1069508] },
        { id: 12, link: "https://www.tunisietravail.net/c-12/", title: { rendered: "Analyste" }, categories: [1069509] },
        { id: 13 },
      ],
    });
    const jobs = await tunisietravail.fetchJobs(query, ctx);
    expect(jobs).toHaveLength(3);
    expect(jobs[0]).toMatchObject({
      company: "Xtensus Tunisie",
      title: "Analyste Fonctionnel – H/F",
      location: "Ariana, Tunisie",
      tags: ["Administrative"],
      description: "Missions",
    });
    expect(jobs[0].postedAt?.toISOString()).toBe("2026-10-11T05:00:50.000Z");
    expect(jobs[1]).toMatchObject({ company: "Canada", title: "Analystes", location: "Canada" });
    expect(jobs[2]).toMatchObject({ company: "Unknown company", title: "Analyste", location: "Tunisie" });
  });
});
