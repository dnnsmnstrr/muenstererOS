import { type RequestHandler } from '@sveltejs/kit';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { EMAIL, links } from '../../../lib/config';

const DEFAULT_SIZE = 200;
const AVATAR_CACHE_CONTROL = 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400';

function createGravatarUrl(email: string, size: number = DEFAULT_SIZE) {
	const hash = crypto.createHash('sha256').update(email).digest('hex');
	return `https://www.gravatar.com/avatar/${hash}?s=${size}`;
}

function cachedRedirect(location: string) {
	return new Response(null, {
		status: 302,
		headers: {
			Location: location,
			'Cache-Control': AVATAR_CACHE_CONTROL
		}
	});
}

export const GET: RequestHandler = async ({ url }) => {
	let modifier = '';
	let fileType = 'jpeg';

	// external services
	if (url.searchParams.has('gravatar')) {
		const gravatarUrl = createGravatarUrl(
			EMAIL,
			url.searchParams.get('size') ? parseInt(url.searchParams.get('size')!) : DEFAULT_SIZE
		);
		return cachedRedirect(gravatarUrl);
	}
	if (url.searchParams.has('github')) {
		return cachedRedirect(links.github + '.png');
	}

	// local files
	if (url.search === '?square') {
		modifier = '-square';
	}
	const imagePath = path.resolve(`static/images/avatar${modifier}.${fileType}`);
	const imageBuffer = fs.readFileSync(imagePath);

	return new Response(imageBuffer, {
		status: 200,
		headers: {
			'Content-Type': 'image/' + fileType,
			'Cache-Control': AVATAR_CACHE_CONTROL
		}
	});
};
