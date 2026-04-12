import { nanoid } from 'nanoid';

const ALLOWED_IMAGE_TYPES = new Set([
	'image/gif',
	'image/jpeg',
	'image/png',
	'image/webp',
]);

const ALLOWED_VIDEO_TYPES = new Set([
	'video/mp4',
	'video/quicktime',
	'video/webm',
]);

const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10 MB
const MAX_VIDEO_SIZE = 500 * 1024 * 1024; // 500 MB

function getExtension(contentType: string): string {
	const map: Record<string, string> = {
		'image/gif': 'gif',
		'image/jpeg': 'jpg',
		'image/png': 'png',
		'image/webp': 'webp',
		'video/mp4': 'mp4',
		'video/quicktime': 'mov',
		'video/webm': 'webm',
	};
	return map[contentType] ?? 'bin';
}

interface UploadResult {
	key: string;
	size: number;
	url: string;
}

/**
 * Upload a file to the tenant's R2 bucket.
 * Key format: {tenantId}/{category}/{id}/{filename}
 */
export async function uploadFile(
	bucket: R2Bucket,
	options: {
		category: 'clients' | 'exercises' | 'settings';
		data: ArrayBuffer;
		entityId: string;
		filename: string;
		tenantId: string;
		type: string;
	},
): Promise<UploadResult> {
	const ext = getExtension(options.type);
	const key = `${options.tenantId}/${options.category}/${options.entityId}/${options.filename}.${ext}`;

	await bucket.put(key, options.data, {
		httpMetadata: {
			contentType: options.type,
		},
	});

	return {
		key,
		size: options.data.byteLength,
		// In production, this would be a public R2 URL or signed URL
		url: `https://assets.ptprohub.com/${key}`,
	};
}

/**
 * Validate an uploaded image file.
 */
export function validateImage(file: File): string | null {
	if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
		return `Invalid image type: ${file.type}. Allowed: JPEG, PNG, WebP, GIF.`;
	}
	if (file.size > MAX_IMAGE_SIZE) {
		return `Image too large: ${Math.round(file.size / 1024 / 1024)}MB. Max: 10MB.`;
	}
	return null;
}

/**
 * Validate an uploaded video file.
 */
export function validateVideo(file: File): string | null {
	if (!ALLOWED_VIDEO_TYPES.has(file.type)) {
		return `Invalid video type: ${file.type}. Allowed: MP4, WebM, MOV.`;
	}
	if (file.size > MAX_VIDEO_SIZE) {
		return `Video too large: ${Math.round(file.size / 1024 / 1024)}MB. Max: 500MB.`;
	}
	return null;
}

/**
 * Delete a file from R2 by key.
 */
export async function deleteFile(
	bucket: R2Bucket,
	key: string,
): Promise<void> {
	await bucket.delete(key);
}

export { MAX_IMAGE_SIZE, MAX_VIDEO_SIZE, nanoid };
