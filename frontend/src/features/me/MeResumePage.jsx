import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api/endpoints';
import { usePaths } from '@/lib/paths';
import { errorMessage, formatDate } from '@/lib/format';
import { useResource } from '@/hooks/useResource';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/alert-dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { FadeIn, PageHeader, SectionLabel } from '@/components/shared/PageHeader';
import { QualityChecksPreview, ResumeQualityReport } from '@/components/shared/ResumeQuality';
import { ResumeUploadForm } from '@/components/shared/ResumeUpload';
import { ErrorState } from '@/components/shared/states';

const UPLOAD_NOTE = 'Stored in your account so you can apply and check your fit in one click. Replace or delete it at any time.';

function ResumeSkeleton() {
  return (
    <div role="status" aria-label="Loading your resume" className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_17rem]">
      <div>
        <div className="flex items-center gap-8">
          <Skeleton className="size-[120px] rounded-full" />
          <div className="flex-1 space-y-3"><Skeleton className="h-8 w-40" /><Skeleton className="h-4 w-full max-w-md" /></div>
        </div>
        <div className="mt-12 space-y-5">
          {[0, 1, 2, 3, 4].map((row) => <Skeleton key={row} className="h-12 w-full" />)}
        </div>
      </div>
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

/** No resume yet: the upload, and what the score will look at. */
function UploadPrompt({ onUploaded }) {
  return (
    <FadeIn className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-16">
      <div className="max-w-lg">
        <h2 className="font-display text-2xl font-light tracking-[-0.025em] text-gray-900">Upload your resume</h2>
        <p className="mt-1.5 mb-6 text-[15px] leading-relaxed text-gray-600">
          You get a score out of 100, a grade, and suggestions that quote the lines worth rewriting.
        </p>
        <ResumeUploadForm
          onSubmit={async (file) => onUploaded(await api.me.putResume(file))}
          submitLabel="Upload and score"
          busyLabel="Scoring"
          note={UPLOAD_NOTE}
        />
      </div>
      <section aria-labelledby="what-is-checked">
        <SectionLabel><span id="what-is-checked">What is checked</span></SectionLabel>
        <QualityChecksPreview className="mt-3" />
      </section>
    </FadeIn>
  );
}

/** The side rail: which file the score is for, what was found in it, and the file actions. */
function FilePanel({ resume, onUploaded, onDeleted }) {
  const [replacing, setReplacing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const remove = async () => {
    setDeleting(true);
    try {
      onDeleted(await api.me.removeResume());
      toast.success('Resume deleted');
    } catch (error) {
      toast.error('The resume could not be deleted', { description: errorMessage(error) });
      setDeleting(false);
      setConfirming(false);
    }
  };

  return (
    <aside aria-label="Resume file" className="rounded-2xl border border-gray-200/70 bg-white p-5 lg:sticky lg:top-28 lg:self-start">
      <SectionLabel>File</SectionLabel>
      <div className="mt-3 border-t border-gray-200/70 pt-4">
        <p className="text-sm font-medium break-all text-gray-900">{resume.filename}</p>
        <p className="mt-0.5 text-[13px] text-gray-600">Updated {formatDate(resume.updated_at)}</p>
      </div>
      <dl className="mt-4 space-y-3 border-t border-gray-200/70 pt-4 text-sm">
        <div>
          <dt className="text-[13px] text-gray-600">Experience found</dt>
          <dd className="mt-0.5 text-gray-900">
            {resume.years_experience != null ? `About ${resume.years_experience} year${resume.years_experience === 1 ? '' : 's'}` : 'Not stated'}
          </dd>
        </div>
        <div>
          <dt className="text-[13px] text-gray-600">Skills found</dt>
          <dd className="mt-1.5">
            {resume.skills?.length ? (
              <ul className="flex flex-wrap gap-1.5">
                {resume.skills.slice(0, 14).map((skill) => (
                  <li key={skill} className="rounded-full border border-gray-200 px-2.5 py-0.5 text-[13px] font-medium text-gray-700">{skill}</li>
                ))}
              </ul>
            ) : <span className="text-gray-600">None recognised</span>}
          </dd>
        </div>
      </dl>

      <div className="mt-5 border-t border-gray-200/70 pt-5">
        {replacing ? (
          <ResumeUploadForm
            label="New resume"
            onSubmit={async (file) => {
              onUploaded(await api.me.putResume(file));
              setReplacing(false);
              toast.success('Resume replaced', { description: 'The score has been worked out again.' });
            }}
            submitLabel="Upload and score"
            busyLabel="Scoring"
            onCancel={() => setReplacing(false)}
          />
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setReplacing(true)}>Replace</Button>
            <Button variant="ghost" className="text-rose-700 hover:bg-rose-50 hover:text-rose-800" onClick={() => setConfirming(true)}>Delete</Button>
          </div>
        )}
        <p className="mt-4 text-[13px] leading-relaxed text-gray-600">
          The quality score is for you. Recruiters never see it; they see a resume only when you apply with it.
        </p>
      </div>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Delete your saved resume?"
        description="The file and its score are removed from your account. Applications you already sent are not affected."
        confirmLabel="Delete resume"
        destructive
        busy={deleting}
        onConfirm={remove}
      />
    </aside>
  );
}

/** /me/resume: the saved resume, its full quality report, and replace or delete. */
export function MeResumePage() {
  const paths = usePaths();
  const { data, error, loading, reload, setData } = useResource('me-profile', api.me.profile);
  const resume = data?.profile.resume;

  return (
    <>
      <PageHeader
        title="Your resume"
        back={{ to: paths.me, label: 'Home' }}
        description="How strong the resume is on its own, before it is compared with any job."
      />
      {loading && <ResumeSkeleton />}
      {error && <ErrorState title="Your resume could not be loaded" error={error} onRetry={reload} />}
      {data && !resume && <UploadPrompt onUploaded={setData} />}
      {resume && (
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-16">
          <ResumeQualityReport key={resume.updated_at} quality={resume.quality} className="min-w-0" />
          <FilePanel resume={resume} onUploaded={setData} onDeleted={setData} />
        </div>
      )}
    </>
  );
}
