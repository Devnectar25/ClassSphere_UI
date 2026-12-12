'use client';

interface PaginationBarProps {
    page: number;
    pageSize: number;
    total: number;
    onPageChange: (page: number) => void;
}

export default function PaginationBar({ page, pageSize, total, onPageChange }: PaginationBarProps) {
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    if (total <= pageSize) return null;

    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * pageSize + 1;
    const end = Math.min(total, safePage * pageSize);

    return (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', paddingTop: '12px', marginTop: '10px', borderTop: '1px solid var(--cs-border-subtle)' }}>
            <span style={{ fontSize: '12px', color: 'var(--cs-text-muted)' }}>
                Showing {start}–{end} of {total}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <button
                    type="button"
                    className="btn-secondary"
                    disabled={safePage <= 1}
                    onClick={() => onPageChange(safePage - 1)}
                    style={{ padding: '4px 10px', fontSize: '12px' }}
                >
                    Prev
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                    <button
                        key={p}
                        type="button"
                        onClick={() => onPageChange(p)}
                        style={{
                            minWidth: '30px',
                            height: '28px',
                            borderRadius: '6px',
                            fontSize: '12px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            border: p === safePage ? '1px solid var(--cs-primary)' : '1px solid var(--cs-border)',
                            background: p === safePage ? 'var(--cs-primary)' : '#FFFFFF',
                            color: p === safePage ? '#FFFFFF' : 'var(--cs-text-primary)',
                        }}
                    >
                        {p}
                    </button>
                ))}
                <button
                    type="button"
                    className="btn-secondary"
                    disabled={safePage >= totalPages}
                    onClick={() => onPageChange(safePage + 1)}
                    style={{ padding: '4px 10px', fontSize: '12px' }}
                >
                    Next
                </button>
            </div>
        </div>
    );
}
