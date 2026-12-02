import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/urls';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: ['/', '/login', '/certificate/verify/'], disallow: ['/api/', '/admin', '/studio', '/approvals', '/team', '/insights', '/scorm/', '/me'] }],
    sitemap: `${SITE_URL}/sitemap.xml`, host: SITE_URL,
  };
}
