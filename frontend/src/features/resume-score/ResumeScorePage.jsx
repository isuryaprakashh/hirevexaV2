import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@/lib/api/endpoints';
import { usePaths } from '@/lib/paths';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useCandidate } from '@/app/auth-context';
import { Button } from '@/components/ui/button';
import { FadeIn, SectionLabel } from '@/components/shared/PageHeader';
import { QualityChecksPreview, ResumeQualityReport } from '@/components/shared/ResumeQuality';
import { ResumeUploadForm } from '@/components/shared/ResumeUpload';

const NOTHING_STORED = 'Your resume is read once to work out the score, then discarded. Nothing is stored, and no account is needed.';

/** After a score: keep it in an account, or score another file. */
function NextSteps({ onAgain }) {
  const paths = usePaths();
  const candidate = useCandidate();
  return (
    <aside aria-label="What next" className="space-y-5 rounded-2xl border border-gray-200/70 bg-white p-5 lg:sticky lg:top-8 lg:self-start">
      <div>
        <p className="text-sm font-medium text-gray-900">Nothing was stored</p>
        <p className="mt-1 text-[13px] leading-relaxed text-gray-600">This report exists only on this page. Leave it and it is gone.</p>
      </div>
      <div className="border-t border-gray-200/70 pt-5">
        {candidate ? (
          <>
            <p className="text-sm font-medium text-gray-900">Keep it in your account</p>
            <p className="mt-1 text-[13px] leading-relaxed text-gray-600">Save this resume to apply and check your fit in one click.</p>
            <Button asChild variant="outline" size="sm" className="mt-3"><Link to={paths.meResume}>Go to your resume</Link></Button>
          </>
        ) : (
          <>
            <p className="text-sm font-medium text-gray-900">Want to keep track?</p>
            <p className="mt-1 text-[13px] leading-relaxed text-gray-600">
              A free candidate account saves your resume and its score, and keeps every application in one place.
            </p>
            <Button asChild variant="outline" size="sm" className="mt-3"><Link to="/signup?role=candidate">Create a candidate account</Link></Button>
          </>
        )}
      </div>
      <div className="border-t border-gray-200/70 pt-5">
        <Button variant="ghost" size="sm" className="-ml-3" onClick={onAgain}>Score another resume</Button>
      </div>
    </aside>
  );
}

/**
 * /resume-score: a free, job-independent resume quality report. No account,
 * nothing stored; the same report a candidate sees for their saved resume.
 */
export function ResumeScorePage() {
  useDocumentTitle('Score your resume');
  const [quality, setQuality] = useState(null);
  const again = () => { setQuality(null); window.scrollTo({ top: 0 }); };

  return (
    <>
      <FadeIn>
        <h1 className="font-display text-4xl font-light tracking-[-0.04em] sm:text-5xl sm:leading-[1.05]">Score your <em className="accent-serif text-emerald-700">resume</em></h1>
        <p className="mt-3 max-w-2xl text-[17px] font-light leading-relaxed text-gray-600">
          Seven checks recruiters care about, a score out of 100, and suggestions that quote the exact lines to improve. It looks at the resume on its own, not against a job.
        </p>
      </FadeIn>

      <div className="mt-10 border-t border-gray-200/70 pt-10">
        {quality ? (
          <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_16rem] lg:gap-16">
            <ResumeQualityReport quality={quality} className="min-w-0" />
            <NextSteps onAgain={again} />
          </div>
        ) : (
          <FadeIn delay={0.05} className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-16">
            <div className="max-w-lg">
              <ResumeUploadForm
                onSubmit={async (file) => setQuality(await api.public.resumeQuality(file))}
                label="Your resume"
                submitLabel="Score my resume"
                busyLabel="Scoring"
                note={NOTHING_STORED}
              />
            </div>
            <section aria-labelledby="what-is-checked">
              <SectionLabel><span id="what-is-checked">What is checked</span></SectionLabel>
              <QualityChecksPreview className="mt-3" />
            </section>
          </FadeIn>
        )}
      </div>
    </>
  );
}
