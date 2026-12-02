// Builds standards-compliant SCORM 1.2 and SCORM 2004 (4th edition) packages for any module.
import JSZip from 'jszip';
import type { ModuleContent } from '../types';
import type { ColorTokens } from '../branding';
import { SCORM_WRAPPER, PLAYER, CONFETTI } from './runtime';

export type ScormStandard = '1.2' | '2004';
export type ScormInput = {
  id: string; title: string; description: string; version_no: number; pass_mark: number; content: ModuleContent;
  brand: { product_name: string; colors: Partial<ColorTokens>; font_heading: string; font_body: string; logo_url?: string | null };
};

const x = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ident = (s: string) => 'ELV_' + s.replace(/[^A-Za-z0-9]/g, '').slice(0, 40);

export function manifest(m: ScormInput, std: ScormStandard): string {
  const id = ident(m.id); const files = ['index.html', 'scorm.js', 'player.js', 'course.js', 'styles.css'];
  const res = files.map((f) => `      <file href="${f}"/>`).join('\n');
  if (std === '1.2') return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="${id}" version="${m.version_no}"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.imsproject.org/xsd/imscp_rootv1p1p2 imscp_rootv1p1p2.xsd http://www.imsglobal.org/xsd/imsmd_rootv1p2p1 imsmd_rootv1p2p1.xsd http://www.adlnet.org/xsd/adlcp_rootv1p2 adlcp_rootv1p2.xsd">
  <metadata><schema>ADL SCORM</schema><schemaversion>1.2</schemaversion></metadata>
  <organizations default="ORG_${id}">
    <organization identifier="ORG_${id}">
      <title>${x(m.title)}</title>
      <item identifier="ITEM_${id}" identifierref="RES_${id}" isvisible="true">
        <title>${x(m.title)}</title>
        <adlcp:masteryscore>${m.pass_mark}</adlcp:masteryscore>
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="RES_${id}" type="webcontent" adlcp:scormtype="sco" href="index.html">
${res}
    </resource>
  </resources>
</manifest>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="${id}" version="${m.version_no}"
  xmlns="http://www.imsglobal.org/xsd/imscp_v1p1" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_v1p3"
  xmlns:adlseq="http://www.adlnet.org/xsd/adlseq_v1p3" xmlns:adlnav="http://www.adlnet.org/xsd/adlnav_v1p3"
  xmlns:imsss="http://www.imsglobal.org/xsd/imsss" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.imsglobal.org/xsd/imscp_v1p1 imscp_v1p1.xsd http://www.adlnet.org/xsd/adlcp_v1p3 adlcp_v1p3.xsd http://www.adlnet.org/xsd/adlseq_v1p3 adlseq_v1p3.xsd http://www.adlnet.org/xsd/adlnav_v1p3 adlnav_v1p3.xsd http://www.imsglobal.org/xsd/imsss imsss_v1p0.xsd">
  <metadata><schema>ADL SCORM</schema><schemaversion>2004 4th Edition</schemaversion></metadata>
  <organizations default="ORG_${id}">
    <organization identifier="ORG_${id}">
      <title>${x(m.title)}</title>
      <item identifier="ITEM_${id}" identifierref="RES_${id}" isvisible="true">
        <title>${x(m.title)}</title>
        <imsss:sequencing>
          <imsss:objectives>
            <imsss:primaryObjective objectiveID="PRIMARY_${id}" satisfiedByMeasure="true">
              <imsss:minNormalizedMeasure>${(m.pass_mark / 100).toFixed(2)}</imsss:minNormalizedMeasure>
            </imsss:primaryObjective>
          </imsss:objectives>
          <imsss:deliveryControls completionSetByContent="true" objectiveSetByContent="true"/>
        </imsss:sequencing>
      </item>
      <imsss:sequencing><imsss:controlMode choice="true" flow="true"/></imsss:sequencing>
    </organization>
  </organizations>
  <resources>
    <resource identifier="RES_${id}" type="webcontent" adlcp:scormType="sco" href="index.html">
${res}
    </resource>
  </resources>
</manifest>`;
}

const hex = (c: string | undefined, d: string) => (c && /^#[0-9a-f]{3,6}$/i.test(c) ? c : d);

export function styles(m: ScormInput) {
  const c = m.brand.colors;
  return `:root{--ink:${hex(c.text, '#1E1E1E')};--bg:${hex(c.bg, '#F7F5F2')};--card:${hex(c.surface, '#fff')};--alt:${hex(c['surface-alt'], '#E7E2DB')};--accent:${hex(c.accent, '#27455C')};--g1:${hex(c['game-1'], '#27455C')};--g2:${hex(c['game-2'], '#4F8FBF')};--ok:${hex(c.success, '#2E7D4F')};--bad:${hex(c.danger, '#B42318')};--muted:${hex(c.muted, '#5E5E5E')}}
*{box-sizing:border-box}body{margin:0;font-family:${m.brand.font_body.replace(/[;{}<>]/g, '')};background:var(--bg);color:var(--ink);line-height:1.5}
h1,h2,h3{font-family:${m.brand.font_heading.replace(/[;{}<>]/g, '')};font-weight:300;letter-spacing:.06em;text-transform:uppercase}h1{font-size:2.4rem}h2{font-size:1.6rem}
#app{max-width:900px;margin:0 auto;padding:24px;min-height:100vh;display:flex;flex-direction:column}main{flex:1;display:flex;align-items:center}
.scene{width:100%}.eyebrow{font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:var(--muted)}.lead{font-size:1.15rem;color:var(--muted)}.pre{white-space:pre-line}
.bar{height:4px;background:#0001;border-radius:4px;overflow:hidden}.bar div{height:100%;background:var(--accent);transition:width .5s}
.pts{list-style:none;padding:0}.pts li{display:flex;gap:14px;align-items:flex-start;background:var(--card);border:1px solid #0001;padding:14px;margin:8px 0;border-radius:3px;animation:rise .5s both}
.pts span{flex:none;width:28px;height:28px;border-radius:50%;background:linear-gradient(135deg,var(--g1),var(--g2));color:#fff;display:flex;align-items:center;justify-content:center;font-size:13px}
.callout{background:linear-gradient(135deg,var(--g1),var(--g2));color:#fff;padding:36px;border-radius:3px;font-size:1.4rem}.callout .eyebrow{color:#fffb}
.stat{font-size:6rem;font-weight:300;margin:10px 0;background:linear-gradient(135deg,var(--g1),var(--g2));-webkit-background-clip:text;color:transparent}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}.card{background:var(--card);border:1px solid #0001;padding:16px;border-radius:3px}
nav{display:flex;justify-content:space-between;align-items:center;padding-top:16px;border-top:1px solid #0001}
button{font:inherit;padding:10px 18px;border-radius:3px;border:1px solid #0003;background:var(--card);color:var(--ink);cursor:pointer}button.primary{background:var(--ink);color:#fff;border-color:var(--ink)}button:disabled{opacity:.5}
.opt{display:block;width:100%;text-align:left;margin:8px 0;background:var(--card);padding:14px;border:1px solid #0002;border-radius:3px}.opt.ok{border-color:var(--ok);background:#2e7d4f14}.opt.bad{border-color:var(--bad);background:#b4231814;animation:shake .3s}
.quiz{background:linear-gradient(140deg,#0F1B26,var(--g1));color:#fff;padding:28px;border-radius:3px;margin-top:16px}.quiz .opt{background:#ffffff14;color:#fff;border-color:#ffffff30}.quiz select,.inp{padding:8px;border-radius:3px;font:inherit}
.qhead{display:flex;justify-content:space-between;opacity:.8;font-size:14px}.fb{min-height:24px;margin-top:12px}.fb.ok{color:#86efac}.fb.bad{color:#fda4af}
.result{text-align:center;margin:auto}.ring{font-size:4rem;font-weight:300;width:160px;height:160px;border-radius:50%;border:8px solid var(--accent);display:flex;align-items:center;justify-content:center;margin:0 auto}.result.pass .ring{border-color:var(--ok)}
img{max-width:100%;border-radius:3px}.hint{font-size:13px;color:var(--muted)}
.flips{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}.flip{position:relative;min-height:150px;padding:18px;text-align:center;background:linear-gradient(135deg,var(--g1),var(--g2));color:#fff;border:0}.flip .b{display:none}.flip.on{background:var(--card);color:var(--ink);border:1px solid #0002}.flip.on .f{display:none}.flip.on .b{display:block}
.acc{background:var(--card);border:1px solid #0001;margin:8px 0;padding:12px 16px;border-radius:3px}.acc summary{cursor:pointer;font-weight:600}
.steps{list-style:none;padding:0;border-left:2px solid var(--accent);margin-left:8px}.steps li{padding:8px 0 14px 18px;position:relative}.steps li:before{content:'';position:absolute;left:-7px;top:12px;width:12px;height:12px;border-radius:50%;background:var(--accent)}.steps b{display:block}.steps span{color:var(--muted)}
.hs{position:relative}.hs img{width:100%}.spot{position:absolute;transform:translate(-50%,-50%);width:34px;height:34px;padding:0;border-radius:50%;background:var(--accent);color:#fff;border:2px solid #fff;box-shadow:0 0 0 6px #ffffff55}.spot.seen{background:var(--ok)}
@keyframes rise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}@keyframes shake{25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}
.a-rise,.a-slide{animation:rise .5s both}.a-fade{animation:rise .8s both}.a-zoom{animation:rise .5s both}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}`;
}

export async function buildScormPackage(m: ScormInput, std: ScormStandard): Promise<Uint8Array> {
  const zip = new JSZip();
  const course = { id: m.id, title: m.title, version: m.version_no, pass_mark: m.pass_mark, content: { scenes: m.content.scenes, quiz: m.content.quiz } };
  zip.file('imsmanifest.xml', manifest(m, std));
  zip.file('index.html', `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${x(m.title)}</title><link rel="stylesheet" href="styles.css"></head>
<body><div id="app" role="main" aria-live="polite"></div><script src="scorm.js"></script><script src="course.js"></script><script src="player.js"></script></body></html>`);
  zip.file('styles.css', styles(m));
  zip.file('scorm.js', SCORM_WRAPPER + '\n' + CONFETTI);
  zip.file('course.js', 'window.COURSE = ' + JSON.stringify(course).replace(/</g, '\\u003c') + ';');
  zip.file('player.js', PLAYER);
  zip.file('README.txt', `${m.title} — v${m.version_no}\nSCORM ${std === '1.2' ? '1.2' : '2004 4th Edition'} package generated by Elevate LMS.\nUpload the zip to any SCORM-conformant LMS.`);
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
