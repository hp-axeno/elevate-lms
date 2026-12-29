// Checks whether an uploaded zip is a usable SCORM 1.2 / 2004 package, and explains every problem in plain words.
// Pure logic, no I/O: the caller (the browser, after unzipping) supplies the manifest text, the list of files and, optionally, a way to read text files.
//
// Two kinds of check:
//  • structure: the manifest, identifiers, launch files, file paths, sizes (what the standard says a package must contain)
//  • behaviour: a static scan of the HTML and JavaScript for the calls a SCO makes to the LMS (initialise, report status, finish)
// A static check cannot prove a package runs correctly in every LMS. Real certainty needs a conformance tool such as SCORM Cloud.
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { arr, attr, child, detectVersion, joinPath, text, type Node } from './manifest';

export type Level = 'error' | 'warning' | 'info' | 'ok';
export type Check = { id: string; level: Level; title: string; detail: string; fix?: string };
export type Verdict = 'pass' | 'warnings' | 'fail';
export type ValidationReport = {
  verdict: Verdict; version: '1.2' | '2004' | null; edition: string; title: string; checks: Check[];
  counts: { errors: number; warnings: number; passed: number }; behaviourScanned: boolean;
};
export type PackageInput = {
  manifestXml: string;
  /** folder the manifest was found in, when it is not at the top of the zip ("" or undefined = top) */
  manifestDir?: string;
  files: { path: string; size: number }[];
  /** reads one text file of the package (HTML or JavaScript) for the behaviour scan; return undefined when it cannot be read */
  readText?: (path: string) => Promise<string | undefined>;
};

/** Same limits as the import route (src/app/api/scorm/import/route.ts). */
export const MAX_FILES = 20000;
export const MAX_TOTAL_BYTES = 500 * 1024 * 1024;
const SCAN_MAX_FILE = 3 * 1024 * 1024; const SCAN_MAX_FILES = 400; const SCAN_MAX_TOTAL = 30 * 1024 * 1024;
export const LIMITS_NOTE = 'This check reads the package without running it. It finds the usual problems, but it cannot prove the course plays correctly in every LMS. For certainty, test it in your LMS or in SCORM Cloud.';

const VERSIONS_12 = ['1.2'];
const VERSIONS_2004 = ['2004 2nd edition', '2004 3rd edition', '2004 4th edition', 'cam 1.3'];
const first = <T,>(list: T[], n = 5) => list.slice(0, n);
const listed = (list: string[], n = 4) => first(list, n).join(', ') + (list.length > n ? ` and ${list.length - n} more` : '');
const bare = (href: string) => href.split(/[?#]/)[0]!;
const isHtml = (p: string) => /\.(html?|xhtml)$/i.test(bare(p));

export async function validatePackage(inp: PackageInput): Promise<ValidationReport> {
  const checks: Check[] = [];
  const ok = (id: string, title: string, detail: string) => checks.push({ id, level: 'ok', title, detail });
  const bad = (id: string, title: string, detail: string, fix?: string) => checks.push({ id, level: 'error', title, detail, fix });
  const warn = (id: string, title: string, detail: string, fix?: string) => checks.push({ id, level: 'warning', title, detail, fix });
  const info = (id: string, title: string, detail: string) => checks.push({ id, level: 'info', title, detail });
  let version: '1.2' | '2004' | null = null; let edition = ''; let title = ''; let scanned = false;
  const done = (): ValidationReport => {
    const errors = checks.filter((c) => c.level === 'error').length; const warnings = checks.filter((c) => c.level === 'warning').length;
    return { verdict: errors ? 'fail' : warnings ? 'warnings' : 'pass', version, edition, title, checks, counts: { errors, warnings, passed: checks.filter((c) => c.level === 'ok').length }, behaviourScanned: scanned };
  };

  // ---- the package as a whole
  if (inp.files.length > MAX_FILES) bad('too-many-files', 'Too many files', `The package has ${inp.files.length} files; the limit is ${MAX_FILES}.`, 'Remove unused files and publish again.');
  const total = inp.files.reduce((a, f) => a + f.size, 0);
  if (total > MAX_TOTAL_BYTES) bad('too-big', 'Package too large', `The package is ${(total / 1048576).toFixed(0)} MB; the limit is ${MAX_TOTAL_BYTES / 1048576} MB.`, 'Compress large videos and images, then publish again.');
  else ok('size', 'Size is within the limit', `${inp.files.length} files, ${(total / 1048576).toFixed(1)} MB.`);

  // ---- the manifest file
  if (inp.manifestDir) warn('manifest-location', 'The manifest is inside a folder', `imsmanifest.xml is in "${inp.manifestDir.replace(/\/$/, '')}", not at the top of the zip. The standard needs it at the top, and some LMSs will refuse the package.`, 'Zip the contents of the folder, not the folder itself.');
  else ok('manifest-location', 'The manifest is at the top of the zip', 'imsmanifest.xml is where an LMS looks for it.');

  const wf = XMLValidator.validate(inp.manifestXml);
  if (wf !== true) { bad('xml', 'The manifest is not valid XML', `imsmanifest.xml cannot be read: ${wf.err.msg} (line ${wf.err.line}).`, 'Re-publish the course from the authoring tool; do not edit the manifest by hand.'); return done(); }
  const doc = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_', removeNSPrefix: false, parseTagValue: false, trimValues: true }).parse(inp.manifestXml) as Node;
  const manifest = child(doc, 'manifest') as Node | undefined;
  if (!manifest) { bad('root', 'This is not a SCORM manifest', 'The file has no <manifest> element, so an LMS cannot tell what the package contains.', 'Check that the zip is a SCORM export, not another kind of file.'); return done(); }
  ok('xml', 'The manifest is valid XML', 'imsmanifest.xml can be read.');

  // ---- standard and version
  const meta = child(manifest, 'metadata') as Node | undefined;
  const schema = text(child(meta, 'schema')); const schemaversion = text(child(meta, 'schemaversion'));
  version = detectVersion(manifest, schemaversion); edition = schemaversion || (version === '2004' ? '2004' : '1.2');
  const sv = schemaversion.toLowerCase();
  if (!schema || !schemaversion) warn('schema', 'The SCORM version is not declared', 'The manifest does not say which SCORM version it follows (ADL SCORM and a schema version). Some LMSs guess, some refuse.', 'Re-publish from the authoring tool and pick SCORM 1.2 or SCORM 2004.');
  else if (schema.toLowerCase() !== 'adl scorm') warn('schema', 'Unexpected schema name', `The manifest says its schema is "${schema}"; SCORM packages say "ADL SCORM".`, 'Re-publish as SCORM from the authoring tool.');
  else if (![...VERSIONS_12, ...VERSIONS_2004].includes(sv)) warn('schema', 'Unknown SCORM version', `The manifest says version "${schemaversion}", which is not a SCORM version this check knows.`, 'Re-publish as SCORM 1.2 or SCORM 2004.');
  else if ((version === '2004') !== VERSIONS_2004.includes(sv)) warn('schema', 'The version and the manifest disagree', `The manifest says "${schemaversion}", but its namespaces look like SCORM ${version}.`, 'Re-publish from the authoring tool.');
  else ok('schema', `SCORM ${version === '2004' ? '2004' : '1.2'} is declared`, `Schema "${schema}" version "${schemaversion}".`);

  const id = attr(manifest, 'identifier');
  if (!id) bad('manifest-id', 'The manifest has no identifier', 'Every manifest needs a unique identifier attribute. LMSs use it to tell packages apart.', 'Re-publish from the authoring tool.'); else ok('manifest-id', 'The manifest has an identifier', id);

  // ---- organisations, items and resources
  const orgsNode = child(manifest, 'organizations') as Node | undefined;
  const orgs = arr(child(orgsNode, 'organization') as Node | Node[]);
  const defId = attr(orgsNode, 'default');
  const org = orgs.find((o) => attr(o, 'identifier') === defId);
  title = text(child(org ?? orgs[0], 'title'));
  if (!orgs.length) bad('organizations', 'The course has no table of contents', 'The manifest has no <organization>, so there is nothing for the LMS to launch.', 'Re-publish from the authoring tool.');
  else if (!defId || !org) bad('organizations', 'No default organisation', 'The manifest does not name a default organisation that exists. The LMS would not know where to start.', 'Re-publish from the authoring tool.');
  else ok('organizations', 'The table of contents is present', `Default organisation "${defId}".`);

  const resNode = child(manifest, 'resources') as Node | undefined; const baseRes = attr(resNode, 'base');
  type Res = { id: string; href: string; scormType: string; files: string[]; deps: string[] };
  const resources = new Map<string, Res>(); const resList = arr(child(resNode, 'resource') as Node | Node[]);
  for (const r of resList) {
    const base = [attr(manifest, 'base'), baseRes, attr(r, 'base')]; const href = attr(r, 'href');
    resources.set(attr(r, 'identifier'), { id: attr(r, 'identifier'), href: href ? joinPath(...base, href) : '', scormType: attr(r, 'scormtype').toLowerCase(),
      files: arr(child(r, 'file') as Node | Node[]).map((f) => attr(f, 'href')).filter(Boolean).map((h) => joinPath(...base, h)), deps: arr(child(r, 'dependency') as Node | Node[]).map((d) => attr(d, 'identifierref')).filter(Boolean) });
  }
  const itemIds: string[] = []; const launchIds: string[] = []; const broken: string[] = [];
  const walk = (items: Node[]) => {
    for (const it of items) {
      itemIds.push(attr(it, 'identifier'));
      const ref = attr(it, 'identifierref');
      if (ref) { if (!resources.has(ref)) broken.push(`${text(child(it, 'title')) || attr(it, 'identifier')} (→ ${ref})`); else if (attr(it, 'isvisible') !== 'false') launchIds.push(ref); }
      walk(arr(child(it, 'item') as Node | Node[]));
    }
  };
  walk(arr(child(org ?? orgs[0], 'item') as Node | Node[]));
  const allIds = [id, ...orgs.map((o) => attr(o, 'identifier')), ...itemIds, ...resList.map((r) => attr(r, 'identifier'))].filter(Boolean);
  const dup = [...new Set(allIds.filter((v, i) => allIds.indexOf(v) !== i))];
  if (dup.length) bad('duplicate-ids', 'Some identifiers are used twice', `Identifiers must be unique, but these appear more than once: ${listed(dup)}.`, 'Re-publish from the authoring tool; it will create fresh identifiers.');
  else if (allIds.length) ok('duplicate-ids', 'Identifiers are unique', `${allIds.length} identifiers checked.`);
  if (broken.length) bad('broken-ref', 'A menu item points to content that does not exist', `${broken.length} item(s) refer to a resource the manifest does not define: ${listed(broken, 3)}.`, 'Re-publish from the authoring tool.');
  const launches = [...new Set(launchIds)].map((r) => resources.get(r)!);
  if (!launches.length) bad('no-launch', 'Nothing can be launched', 'No visible menu item points to a resource, so the LMS has no content to start.', 'Re-publish from the authoring tool, making sure the course has at least one page.');
  else ok('launch', `${launches.length === 1 ? 'There is one launchable item' : `There are ${launches.length} launchable items`}`, listed(launches.map((l) => l.href || l.id), 3));

  // ---- SCO type and launch files
  const noType = launches.filter((l) => !l.scormType); const assets = launches.filter((l) => l.scormType === 'asset'); const noHref = launches.filter((l) => !l.href);
  if (noHref.length) bad('launch-href', 'A launchable item has no file', `Resource ${listed(noHref.map((l) => l.id), 3)} has no href, so there is no page to open.`, 'Re-publish from the authoring tool.');
  if (noType.length) bad('scormtype', 'Content is not marked as a SCO', `The manifest does not say whether ${listed(noType.map((l) => l.href || l.id), 3)} reports to the LMS (the scormType is missing). Without it the LMS will not track the learner.`, 'Re-publish as SCORM from the authoring tool.');
  else if (assets.length === launches.length && launches.length) warn('scormtype', 'Nothing is marked as trackable', 'Every launchable item is an "asset", which an LMS does not track. Learners would never be marked complete.', 'Mark the main page as a SCO (the authoring tool does this).');
  else if (launches.length) ok('scormtype', 'Content is marked as a SCO', 'The manifest says the course reports to the LMS.');
  const nonHtml = launches.filter((l) => l.href && !isHtml(l.href));
  if (nonHtml.length) bad('launch-type', 'A launch file is not a web page', `${listed(nonHtml.map((l) => l.href), 3)} is not an HTML page. SCORM content must start from an HTML page.`, 'Wrap it in an HTML page.');

  // ---- files named in the manifest exist, with the right capitals
  const exact = new Set(inp.files.map((f) => f.path)); const folded = new Map(inp.files.map((f) => [f.path.toLowerCase(), f.path]));
  const wanted = [...new Set([...launches.map((l) => bare(l.href)), ...[...resources.values()].flatMap((r) => r.files.map(bare))].filter(Boolean))];
  const missing: string[] = []; const wrongCase: string[] = [];
  for (const p of wanted) { if (exact.has(p)) continue; if (folded.has(p.toLowerCase())) wrongCase.push(`${p} (found as ${folded.get(p.toLowerCase())})`); else missing.push(p); }
  if (missing.length) bad('missing-files', 'Files named in the manifest are missing', `${missing.length} file(s) are listed but not in the zip: ${listed(missing)}.`, 'Re-publish and zip the whole output folder, including sub-folders.');
  if (wrongCase.length) bad('file-case', 'File names differ in capital letters', `These match only when capitals are ignored: ${listed(wrongCase, 3)}. It works on Windows and fails on most LMS servers.`, 'Re-publish from the authoring tool, or correct the capitals in the manifest.');
  if (!missing.length && !wrongCase.length && wanted.length) ok('files', 'Every file named in the manifest is in the zip', `${wanted.length} files checked.`);
  const depsBroken = [...resources.values()].flatMap((r) => r.deps.filter((d) => !resources.has(d)).map((d) => `${r.id} → ${d}`));
  if (depsBroken.length) bad('dependencies', 'A resource depends on a resource that does not exist', listed(depsBroken, 3) + '.', 'Re-publish from the authoring tool.');

  // ---- file paths
  const unsafe = inp.files.filter((f) => /(^|\/)\.\.(\/|$)/.test(f.path) || f.path.startsWith('/') || /^[a-z]:/i.test(f.path)).map((f) => f.path);
  const backslash = inp.files.filter((f) => f.path.includes('\\')).map((f) => f.path);
  const oddChars = inp.files.filter((f) => /[#?%]/.test(f.path)).map((f) => f.path);
  const flash = inp.files.filter((f) => /\.swf$/i.test(f.path)).map((f) => f.path); const flashLaunch = launches.some((l) => /\.swf$/i.test(bare(l.href)));
  const serverSide = inp.files.filter((f) => /\.(php|asp|aspx|jsp|cgi|exe)$/i.test(f.path)).map((f) => f.path);
  if (unsafe.length) bad('unsafe-paths', 'Some files have unsafe paths', `These paths try to leave the package folder: ${listed(unsafe, 3)}.`, 'Re-zip the package from the folder that holds imsmanifest.xml.');
  if (backslash.length) warn('backslash', 'Some paths use backslashes', `${backslash.length} file path(s) use "\\" (for example ${backslash[0]}). Zips made by some Windows tools break on other systems.`, 'Re-zip with a standard tool (7-Zip, or "Compress" in the file manager).');
  if (oddChars.length) warn('odd-chars', 'Some file names contain # ? or %', `${listed(oddChars, 3)}. These characters break web addresses in many LMSs.`, 'Rename the files in the authoring tool and publish again.');
  if (flashLaunch) bad('flash', 'The course needs Flash', 'The launch file is a Flash (.swf) file. Browsers no longer run Flash, so it will not play.', 'Re-publish as HTML5 from the authoring tool.');
  else if (flash.length) warn('flash', 'The package contains Flash files', `${listed(flash, 3)} will not play in current browsers.`, 'Re-publish as HTML5 from the authoring tool.');
  if (serverSide.length) warn('server-side', 'The package contains files that cannot run in an LMS', `${listed(serverSide, 3)} are server programs or executables. An LMS serves files; it does not run them.`, 'Remove them or re-publish without them.');
  if (!unsafe.length && !backslash.length && !oddChars.length && !flash.length && !serverSide.length) ok('paths', 'File paths and types look safe', 'No unsafe, unusual or unsupported files were found.');

  // ---- pass mark (SCORM 1.2 masteryscore)
  const masteries: string[] = []; const collect = (items: Node[]) => { for (const it of items) { const m = text(child(it, 'masteryscore')); if (m) masteries.push(m); collect(arr(child(it, 'item') as Node | Node[])); } };
  collect(arr(child(org ?? orgs[0], 'item') as Node | Node[]));
  const badMastery = masteries.filter((m) => !(Number(m) >= 0 && Number(m) <= 100));
  if (badMastery.length) bad('mastery', 'The pass mark is not a number from 0 to 100', `The manifest has a mastery score of "${badMastery[0]}".`, 'Re-publish after fixing the pass mark in the authoring tool.');

  // ---- behaviour: does the content talk to the LMS?
  if (!inp.readText) { info('behaviour', 'Tracking was not checked', 'The files could not be read, so the check for LMS tracking calls was skipped.'); return done(); }
  const toScan = inp.files.filter((f) => /\.(js|mjs|html?|xhtml)$/i.test(f.path) && f.size <= SCAN_MAX_FILE).sort((a, b) => Number(isHtml(b.path)) - Number(isHtml(a.path)));
  let blob = ''; let launchHtml = ''; let bytes = 0; let read = 0;
  const launchPaths = new Set(launches.map((l) => bare(l.href)));
  for (const f of toScan) {
    if (read >= SCAN_MAX_FILES || bytes + f.size > SCAN_MAX_TOTAL) break;
    let t: string | undefined; try { t = await inp.readText(f.path); } catch { t = undefined; }
    if (t === undefined) continue;
    read += 1; bytes += f.size; blob += '\n' + t; if (launchPaths.has(f.path)) launchHtml += '\n' + t;
  }
  scanned = true;
  if (!launches.length) return done();
  const uses12 = /LMSInitialize|LMSSetValue|LMSGetValue|LMSFinish|LMSCommit|cmi\.core\./.test(blob);
  const uses2004 = /API_1484_11|cmi\.completion_status|cmi\.success_status|cmi\.score\.scaled/.test(blob);
  if (!uses12 && !uses2004) {
    bad('no-lms-api', 'The course never talks to the LMS', 'Nothing in the package calls the SCORM functions that report progress. It may open, but the LMS would never learn that a learner finished, so it would stay "incomplete" forever.', 'Re-publish from the authoring tool with SCORM tracking switched on.');
  } else {
    if (version === '1.2' && !uses12) bad('api-mismatch', 'The course uses the wrong SCORM version for tracking', 'The manifest says SCORM 1.2, but the content only uses SCORM 2004 calls. A 1.2 LMS would not understand them.', 'Re-publish with matching versions.');
    else if (version === '2004' && !uses2004) bad('api-mismatch', 'The course uses the wrong SCORM version for tracking', 'The manifest says SCORM 2004, but the content only uses SCORM 1.2 calls. A 2004 LMS would not understand them.', 'Re-publish with matching versions.');
    else ok('lms-api', 'The course talks to the LMS', `Found SCORM ${version === '2004' ? '2004' : '1.2'} tracking calls.`);
    const reports = version === '2004' ? /cmi\.completion_status|cmi\.success_status/.test(blob) : /cmi\.core\.lesson_status/.test(blob);
    if (!reports) warn('status', 'The course may never report completion', 'The content connects to the LMS but nothing sets a completion or pass/fail status. Learners may stay "incomplete".', 'In the authoring tool, set a completion rule and publish again.');
    else ok('status', 'The course reports completion', 'A completion or pass/fail status is set.');
    const ends = version === '2004' ? /\bTerminate\b/.test(blob) : /LMSFinish/.test(blob);
    if (!ends) warn('finish', 'The course may not close its session', 'Nothing calls the function that ends the session, so the LMS may not save the learner\'s last results.', 'Re-publish from the authoring tool.');
  }
  const hostOf = (u: string) => { try { return new URL(u).host; } catch { return ''; } };
  const external = [...new Set([...launchHtml.matchAll(/(?:src|href)\s*=\s*["'](https?:\/\/[^"'\s]+)/gi)].map((m) => hostOf(m[1]!)).filter(Boolean))];
  if (external.length) warn('external', 'The course loads files from the internet', `The start page loads from ${listed(external, 3)}. If the learner is offline or behind a firewall, parts of the course may not appear.`, 'Include those files in the package where you can.');
  return done();
}

/** The report for a zip that has no imsmanifest.xml at all (so there is nothing to validate). */
export function noManifestReport(): ValidationReport {
  return { verdict: 'fail', version: null, edition: '', title: '', behaviourScanned: false, counts: { errors: 1, warnings: 0, passed: 0 },
    checks: [{ id: 'no-manifest', level: 'error', title: 'This is not a SCORM package', detail: 'The zip has no imsmanifest.xml, the file that describes a SCORM course. Without it an LMS cannot tell what the package contains.',
      fix: 'Check that you chose the exported zip (not a source or project file), and that the zip holds imsmanifest.xml at the top level.' }] };
}
