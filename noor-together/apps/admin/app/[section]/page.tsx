import { SectionView } from '../../lib/section-view';
export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  return <SectionView slug={(await params).section} />;
}
