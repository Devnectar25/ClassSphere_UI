import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
    return {
        name: 'ClassSphere',
        short_name: 'ClassSphere',
        description: 'Manage students, fees, attendance and communication.',
        start_url: '/dashboard',
        display: 'standalone',
        background_color: '#F8FAFC',
        theme_color: '#4F46E5',
        icons: [{ src: '/favicon.ico', sizes: 'any', type: 'image/x-icon' }],
    };
}
