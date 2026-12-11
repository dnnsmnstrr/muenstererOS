import { describe, it, expect } from 'vitest';
import { GET } from './+server';

describe('/.well-known/avatar endpoint', () => {
	it('returns a cached 302 redirect for ?github', async () => {
		const response = await GET({
			url: new URL('https://muensterer.tech/.well-known/avatar?github')
		} as any);

		expect(response.status).toBe(302);
		expect(response.headers.get('Location')).toMatch(/github\.com\/.*\.png$/);
		expect(response.headers.get('Cache-Control')).toContain('max-age=3600');
		expect(response.headers.get('Cache-Control')).toContain('s-maxage=86400');
	});

	it('returns a cached 302 redirect for ?gravatar', async () => {
		const response = await GET({
			url: new URL('https://muensterer.tech/.well-known/avatar?gravatar&size=128')
		} as any);

		expect(response.status).toBe(302);
		expect(response.headers.get('Location')).toContain('gravatar.com/avatar/');
		expect(response.headers.get('Location')).toContain('s=128');
		expect(response.headers.get('Cache-Control')).toContain('max-age=3600');
	});

	it('serves the local avatar image from static/images/ with Cache-Control', async () => {
		const response = await GET({
			url: new URL('https://muensterer.tech/.well-known/avatar?square')
		} as any);

		expect(response.status).toBe(200);
		expect(response.headers.get('Content-Type')).toBe('image/jpeg');
		expect(response.headers.get('Cache-Control')).toContain('max-age=3600');
		const buf = await response.arrayBuffer();
		expect(buf.byteLength).toBeGreaterThan(0);
	});
});
