-- Pictures can also come from the business's own site. `src` is that page; null = uploaded by a person.
alter table public.rep_media add column src text check (src is null or char_length(src) <= 1500);
update storage.buckets set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'] where id = 'rep-media';
