import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { useStore } from '../store/useStore';
import { t } from '../i18n/translations';
import { X, Tag } from 'lucide-react';

interface TagInputProps {
    value: string[];
    onChange: (tags: string[]) => void;
}

export default function TagInput({ value, onChange }: TagInputProps) {
    const { language } = useStore();
    const allTags = useLiveQuery(() => db.tags.toArray(), []);

    const addTag = (tag: string) => {
        if (tag && !value.includes(tag)) {
            onChange([...value, tag]);
        }
    };

    const removeTag = (tagToRemove: string) => {
        onChange(value.filter(tag => tag !== tagToRemove));
    };

    const availableTags = allTags?.filter(tag => !value.includes(tag.name)).map(tag => tag.name) || [];

    return (
        <div className="tag-input-container">
            <label htmlFor="tx-tag-select" className="tag-input-label">
                <Tag size={14} aria-hidden="true" /> {t(language, 'tags')}
            </label>

            {value.length > 0 && (
                <div className="selected-tags">
                    {value.map(tag => (
                        <span key={tag} className="tag-chip">
                            #{tag}
                            <button
                                type="button"
                                onClick={() => removeTag(tag)}
                                className="tag-remove"
                                aria-label={`${t(language, 'delete')} #${tag}`}
                                title={`${t(language, 'delete')} #${tag}`}
                            >
                                <X size={12} aria-hidden="true" />
                            </button>
                        </span>
                    ))}
                </div>
            )}

            <select
                id="tx-tag-select"
                className="tag-select"
                value=""
                onChange={(e) => {
                    if (e.target.value) {
                        addTag(e.target.value);
                    }
                }}
            >
                <option value="">
                    {availableTags.length > 0
                        ? t(language, 'addTags')
                        : (allTags?.length === 0
                            ? (language === 'id' ? 'Belum ada tag (buat di Pengaturan)' : 'No tags yet (create in Settings)')
                            : (language === 'id' ? 'Semua tag sudah dipilih' : 'All tags selected'))}
                </option>
                {availableTags.map(tag => (
                    <option key={tag} value={tag}>#{tag}</option>
                ))}
            </select>

            {allTags?.length === 0 && (
                <p className="tag-hint">
                    {language === 'id'
                        ? 'Buat tag baru di Pengaturan pada tab Kategori.'
                        : 'Create tags in Settings under the Categories tab.'}
                </p>
            )}
        </div>
    );
}
