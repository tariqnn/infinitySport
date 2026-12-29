import type { MetadataRoute } from 'next';

const baseUrl = 'https://infinitysportsjo.com';

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = ['', '/sports', '/coaches', '/facilities', '/events', '/booking', '/offers', '/packages/register', '/contact'];
  return routes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: 'monthly',
    priority: route === '' ? 1 : 0.8
  }));
}

