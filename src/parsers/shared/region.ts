import { z } from 'zod';

export const RegionCodeEnum = z.enum([
	'ae', // United Arab Emirates
	'ar', // Argentina
	'at', // Austria
	'au', // Australia
	'ba', // Bosnia and Herzegovina
	'bd', // Bangladesh
	'be', // Belgium
	'bg', // Bulgaria
	'br', // Brazil
	'by', // Belarus
	'ca', // Canada
	'ch', // Switzerland
	'cl', // Chile
	'cn', // China
	'co', // Colombia
	'cu', // Cuba
	'cz', // Czech Republic
	'de', // Germany
	'dk', // Denmark
	'do', // Dominican Republic
	'dz', // Algeria
	'ee', // Estonia
	'eg', // Egypt
	'en', // International
	'es', // Spain
	'eu', // Europe
	'fi', // Finland
	'fr', // France
	'gb', // United Kingdom
	'gr', // Greece
	'gt', // Guatemala
	'hk', // Hong Kong
	'hr', // Croatia
	'hu', // Hungary
	'id', // Indonesia
	'ie', // Ireland
	'il', // Israel
	'in', // India
	'ir', // Iran
	'is', // Iceland
	'it', // Italy
	'jp', // Japan
	'kg', // Kyrgyzstan
	'kh', // Cambodia
	'kr', // South Korea
	'kw', // Kuwait
	'kz', // Kazakhstan
	'lt', // Lithuania
	'lu', // Luxembourg
	'lv', // Latvia
	'ma', // Morocco
	'md', // Moldova
	'mk', // Macedonia
	'mn', // Mongolia
	'mv', // Maldives
	'mx', // Mexico
	'my', // Malaysia
	'nl', // Netherlands
	'no', // Norway
	'nz', // New Zealand
	'pe', // Peru
	'ph', // Philippines
	'pk', // Pakistan
	'pl', // Poland
	'pt', // Portugal
	'qa', // Qatar
	'ro', // Romania
	'rs', // Serbia
	'ru', // Russia
	'sa', // Saudi Arabia
	'se', // Sweden
	'sg', // Singapore
	'si', // Slovenia
	'sk', // Slovakia
	'sx', // Sint Maarten
	'th', // Thailand
	'tr', // Turkey
	'tw', // Taiwan
	'ua', // Ukraine
	'un', // United Nations
	'us', // United States
	'uz', // Uzbekistan
	'vn', // Vietnam
	'wa', // Wales
	'za', // South Africa
]);

export type RegionCode = z.infer<typeof RegionCodeEnum>;
