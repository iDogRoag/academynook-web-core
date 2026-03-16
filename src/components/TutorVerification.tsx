import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  ShieldCheck, ShieldAlert, Upload, Loader2, FileText,
  CheckCircle2, Clock, XCircle, AlertTriangle, CloudUpload,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface Verification {
  id: string;
  document_type: string;
  document_url: string;
  status: string;
  submitted_at: string;
  rejection_reason: string | null;
}

const DOC_TYPES = [
  { key: 'degree', label: 'Degree / Qualification', description: 'Upload your degree certificate or equivalent qualification' },
  { key: 'background_check', label: 'Background Check', description: 'Upload your police clearance or background check document' },
];

const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const MAX_SIZE = 10 * 1024 * 1024;

const statusConfig: Record<string, { icon: typeof CheckCircle2; className: string; label: string }> = {
  pending: { icon: Clock, className: 'bg-yellow-50 text-yellow-700 border-yellow-200', label: 'Under Review' },
  approved: { icon: CheckCircle2, className: 'bg-green-50 text-green-700 border-green-200', label: 'Approved' },
  rejected: { icon: XCircle, className: 'bg-destructive/10 text-destructive border-destructive/20', label: 'Rejected' },
};

export default function TutorVerification() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [verifications, setVerifications] = useState<Verification[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isDragOver, setIsDragOver] = useState<string | null>(null);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const fetchVerifications = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await supabase
      .from('tutor_verifications')
      .select('*')
      .eq('tutor_id', user.id);
    setVerifications((data as Verification[]) ?? []);
    setLoading(false);
  }, [user]);

  useEffect(() => { fetchVerifications(); }, [fetchVerifications]);

  const getVerification = (docType: string) =>
    verifications.find(v => v.document_type === docType);

  const isFullyVerified = DOC_TYPES.every(dt => {
    const v = getVerification(dt.key);
    return v?.status === 'approved';
  });

  const handleUpload = async (docType: string, file: File) => {
    if (!user) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      toast({ title: 'Invalid file type', description: 'Use PDF, JPG, PNG, or WebP.', variant: 'destructive' });
      return;
    }
    if (file.size > MAX_SIZE) {
      toast({ title: 'File too large', description: 'Max 10 MB per file.', variant: 'destructive' });
      return;
    }

    setUploading(docType);
    setUploadProgress(0);

    try {
      const ext = file.name.split('.').pop();
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `${user.id}/${docType}-${Date.now()}.${ext}`;

      // Upload to storage
      const { error: uploadError } = await supabase.storage
        .from('verifications')
        .upload(path, file, { upsert: true });

      if (uploadError) throw uploadError;
      setUploadProgress(80);

      // Create signed URL for admin viewing
      const { data: signedData } = await supabase.storage
        .from('verifications')
        .createSignedUrl(path, 60 * 60 * 24 * 365); // 1 year

      const docUrl = signedData?.signedUrl ?? path;

      // Upsert verification record
      const existing = getVerification(docType);
      if (existing) {
        const { error } = await supabase
          .from('tutor_verifications')
          .update({
            document_url: docUrl,
            status: 'pending',
            submitted_at: new Date().toISOString(),
            rejection_reason: null,
          })
          .eq('id', existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('tutor_verifications')
          .insert({
            tutor_id: user.id,
            document_type: docType,
            document_url: docUrl,
            status: 'pending',
          });
        if (error) throw error;
      }

      setUploadProgress(100);
      toast({ title: 'Document uploaded', description: 'Your document is now under review.' });
      await fetchVerifications();
    } catch (err: unknown) {
      toast({ title: 'Upload failed', description: (err as Error).message, variant: 'destructive' });
    } finally {
      setUploading(null);
      setUploadProgress(0);
    }
  };

  const handleFileInput = (docType: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleUpload(docType, file);
    if (fileInputRefs.current[docType]) fileInputRefs.current[docType]!.value = '';
  };

  const handleDrop = (docType: string, e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(null);
    const file = e.dataTransfer.files?.[0];
    if (file) handleUpload(docType, file);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Status banner */}
      <div className={cn(
        'flex items-start gap-3 p-4 rounded-xl border',
        isFullyVerified
          ? 'bg-green-50 border-green-200'
          : 'bg-amber-50 border-amber-200'
      )}>
        {isFullyVerified ? (
          <ShieldCheck className="h-5 w-5 text-green-600 shrink-0 mt-0.5" />
        ) : (
          <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
        )}
        <div>
          <p className={cn('text-sm font-medium', isFullyVerified ? 'text-green-800' : 'text-amber-800')}>
            {isFullyVerified ? 'Verification Complete' : 'Verification Required'}
          </p>
          <p className={cn('text-xs mt-0.5', isFullyVerified ? 'text-green-600' : 'text-amber-600')}>
            {isFullyVerified
              ? 'Your documents have been approved. You can now apply to tutoring jobs.'
              : 'Upload and get your documents approved to apply to tutoring jobs on the marketplace.'}
          </p>
        </div>
      </div>

      {/* Document cards */}
      {DOC_TYPES.map(dt => {
        const v = getVerification(dt.key);
        const sc = v ? statusConfig[v.status] : null;
        const StatusIcon = sc?.icon ?? Clock;
        const isUploading = uploading === dt.key;

        return (
          <div key={dt.key} className="border rounded-xl p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-medium">{dt.label}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{dt.description}</p>
              </div>
              {v && sc && (
                <Badge variant="outline" className={cn('gap-1 shrink-0', sc.className)}>
                  <StatusIcon className="h-3 w-3" />
                  {sc.label}
                </Badge>
              )}
            </div>

            {/* Rejection reason */}
            {v?.status === 'rejected' && v.rejection_reason && (
              <div className="flex items-start gap-2 p-2.5 rounded-lg bg-destructive/5 border border-destructive/10">
                <AlertTriangle className="h-3.5 w-3.5 text-destructive shrink-0 mt-0.5" />
                <p className="text-xs text-destructive">{v.rejection_reason}</p>
              </div>
            )}

            {/* Upload progress */}
            {isUploading && (
              <div className="space-y-2">
                <Progress value={uploadProgress} className="h-1.5" />
                <p className="text-xs text-muted-foreground">Uploading… {uploadProgress}%</p>
              </div>
            )}

            {/* Upload area - show if no doc, or rejected */}
            {(!v || v.status === 'rejected') && !isUploading && (
              <div
                className={cn(
                  'border-2 border-dashed rounded-lg p-6 text-center transition-colors cursor-pointer',
                  isDragOver === dt.key
                    ? 'border-primary bg-primary/5'
                    : 'border-muted-foreground/20 hover:border-primary/50'
                )}
                onDragOver={e => { e.preventDefault(); setIsDragOver(dt.key); }}
                onDragLeave={() => setIsDragOver(null)}
                onDrop={e => handleDrop(dt.key, e)}
                onClick={() => fileInputRefs.current[dt.key]?.click()}
              >
                <CloudUpload className="h-8 w-8 mx-auto text-muted-foreground/40 mb-2" />
                <p className="text-sm text-muted-foreground">
                  Drag & drop or <span className="text-primary font-medium">click to upload</span>
                </p>
                <p className="text-xs text-muted-foreground mt-1">PDF, JPG, PNG or WebP · max 10 MB</p>
                <input
                  ref={el => { fileInputRefs.current[dt.key] = el; }}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp"
                  className="hidden"
                  onChange={e => handleFileInput(dt.key, e)}
                />
              </div>
            )}

            {/* Submitted doc info */}
            {v && v.status !== 'rejected' && !isUploading && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <FileText className="h-3.5 w-3.5" />
                <span>Submitted {new Date(v.submitted_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// Hook to check verification status
export function useVerificationStatus() {
  const { user, profile } = useAuth();
  const [isVerified, setIsVerified] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user || profile?.user_type !== 'tutor') {
      setIsVerified(false);
      setLoading(false);
      return;
    }

    const check = async () => {
      const { data } = await supabase
        .from('tutor_verifications')
        .select('document_type, status')
        .eq('tutor_id', user.id);

      const approved = (data ?? []).filter(v => v.status === 'approved');
      const requiredTypes = ['degree', 'background_check'];
      const allApproved = requiredTypes.every(t => approved.some(a => a.document_type === t));
      setIsVerified(allApproved);
      setLoading(false);
    };

    check();
  }, [user, profile]);

  return { isVerified, loading };
}
