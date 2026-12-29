// Certificate design types and defaults. Kept free of pdf-lib so browser pages can import them
// without downloading the PDF library (render.ts is for the server).

export const MERGE_FIELDS = [
  { key: 'learner_name', label: 'Learner name' }, { key: 'certification_name', label: 'Certification / course name' }, { key: 'issued_date', label: 'Issue date' },
  { key: 'expiry_date', label: 'Expiry date' }, { key: 'certificate_id', label: 'Certificate number' }, { key: 'verify_url', label: 'Verification link' },
  { key: 'org_name', label: 'Organisation' }, { key: 'description', label: 'Certification description' }, { key: 'job_title', label: 'Learner job title' },
] as const;
export type MergeData = Record<(typeof MERGE_FIELDS)[number]['key'], string>;

export type DesignedConfig = {
  heading: string; intro: string; body: string; footer: string;
  signatory_name: string; signatory_title: string; signatory2_name?: string; signatory2_title?: string;
  primary: string; accent: string; background: string; text: string; border_style: 'double' | 'single' | 'none'; font: 'sans' | 'serif'; show_seal: boolean;
};
export type FieldPos = { key: string; x: number; y: number; size: number; color: string; align: 'left' | 'center' | 'right'; font: 'sans' | 'sans-bold' | 'serif' | 'serif-bold'; text?: string };
export type TemplateRow = { kind: 'designed' | 'background'; page_size: string; config: Partial<DesignedConfig>; fields: FieldPos[] };
export type Asset = { mime: string; bytes: Uint8Array } | null;

export const DEFAULT_DESIGN: DesignedConfig = {
  heading: 'Certificate of Achievement', intro: 'This certifies that', body: 'has successfully completed {{certification_name}}', footer: 'Certificate {{certificate_id}} · Issued {{issued_date}} · Verify at {{verify_url}}',
  signatory_name: 'Head of Learning', signatory_title: 'Learning & Development', primary: '#0C121C', accent: '#C9A227', background: '#FFFFFF', text: '#1E1E1E', border_style: 'double', font: 'serif', show_seal: true,
};
export const DEFAULT_FIELDS: FieldPos[] = [
  { key: 'learner_name', x: 50, y: 46, size: 34, color: '#1E1E1E', align: 'center', font: 'serif-bold' },
  { key: 'certification_name', x: 50, y: 58, size: 18, color: '#1E1E1E', align: 'center', font: 'sans-bold' },
  { key: 'issued_date', x: 25, y: 82, size: 11, color: '#3a3a3a', align: 'center', font: 'sans' },
  { key: 'certificate_id', x: 75, y: 82, size: 11, color: '#3a3a3a', align: 'center', font: 'sans' },
];
