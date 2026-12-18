// Reads public GitHub data with the GraphQL API and saves it to profile/data/github.json.
// Needs GITHUB_TOKEN (the built-in Actions token works). Without it, exits quietly.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dir = path.dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(await readFile(path.join(dir, "config.json"), "utf8"));
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log("No GITHUB_TOKEN set: skipping fetch. Cards will use sample data.");
  process.exit(0);
}

async function gql(query, variables) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json", "User-Agent": "profile-cards" },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors || json));
  return json.data;
}

const MAIN = `query($login:String!){
  user(login:$login){
    followers{ totalCount }
    allRepos: repositories(ownerAffiliations:OWNER){ totalCount }
    contributionsCollection{
      totalCommitContributions totalPullRequestContributions totalIssueContributions restrictedContributionsCount
      contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount contributionLevel } } }
    }
  }
}`;

const REPOS = `query($login:String!, $after:String){
  user(login:$login){
    repositories(ownerAffiliations:OWNER, isFork:false, first:100, after:$after){
      pageInfo{ hasNextPage endCursor }
      nodes{ stargazerCount languages(first:10, orderBy:{field:SIZE, direction:DESC}){ edges{ size node{ name } } } }
    }
  }
}`;

const login = config.username;
const main = (await gql(MAIN, { login })).user;
let stars = 0;
const langs = {};
let after = null;
do {
  const page = (await gql(REPOS, { login, after })).user.repositories;
  for (const r of page.nodes) {
    stars += r.stargazerCount;
    for (const e of r.languages.edges) langs[e.node.name] = (langs[e.node.name] || 0) + e.size;
  }
  after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
} while (after);

const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
const cc = main.contributionsCollection;
const data = {
  fetchedAt: new Date().toISOString(),
  totals: {
    contributions: cc.contributionCalendar.totalContributions,
    commits: cc.totalCommitContributions + cc.restrictedContributionsCount,
    prs: cc.totalPullRequestContributions,
    issues: cc.totalIssueContributions,
    stars,
    repos: main.allRepos.totalCount,
    followers: main.followers.totalCount,
  },
  calendar: cc.contributionCalendar.weeks.flatMap((w) =>
    w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount, level: LEVEL[d.contributionLevel] ?? 0 }))
  ),
  languages: Object.entries(langs).map(([name, size]) => ({ name, size })).sort((a, b) => b.size - a.size),
};

await mkdir(path.join(dir, "data"), { recursive: true });
await writeFile(path.join(dir, "data", "github.json"), JSON.stringify(data, null, 2));
console.log(`Saved ${data.calendar.length} days, ${data.languages.length} languages for ${login}.`);
