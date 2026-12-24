import ActionForm from '@/components/ActionForm';
import DemoLock from '@/components/DemoLock';
import { Alert, Badge, Card, CardTitle, EmptyState, statusBadge } from '@/components/ui';
import { assignClassTeacherAction, assignGradeCoordinatorAction, createStreamAction } from '@/app/actions/streams';

// Owner's view: grades, streams, the class teacher of each stream and the coordinator of each grade.
export default function StreamsCard({ institutionId, streams, coordinators, teachers, isLive }) {
  const teacherOptions = teachers.map((t) => ({ value: t.user_id, label: t.profiles?.full_name ?? 'Teacher' }));
  const grades = [...new Set(streams.map((s) => s.grade_name))];
  const coordinatorFor = (grade) => coordinators.find((c) => c.grade_name === grade);

  return (
    <Card>
      <CardTitle
        title="Streams and class teachers"
        description="List your grades and streams, then assign a class teacher to each stream and a grade coordinator to each grade. Assigned teachers accept first."
      />
      {!isLive ? (
        <div className="mb-4"><Alert tone="warning">Setting up streams is turned off in demo mode.</Alert></div>
      ) : null}

      <div className="space-y-6">
        <DemoLock what="Adding streams">
          <ActionForm
            action={createStreamAction}
            hidden={{ institutionId }}
            submitLabel="Add stream"
            pendingLabel="Adding…"
            fields={[
              { name: 'grade', label: 'Grade', type: 'text', required: true, maxLength: 30, placeholder: 'Grade 10' },
              { name: 'stream', label: 'Stream', type: 'text', required: true, maxLength: 30, placeholder: 'G' },
            ]}
          />
        </DemoLock>

        {streams.length === 0 ? (
          <EmptyState title="No streams yet">Add your first stream, for example Grade 10 stream G.</EmptyState>
        ) : (
          <ul className="divide-y divide-slate-100">
            {streams.map((stream) => {
              const classTeacher = (stream.stream_teachers ?? []).find((t) => t.role === 'class_teacher');
              return (
                <li key={stream.id} className="py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-slate-900">{stream.grade_name} {stream.stream_name}</span>
                    {classTeacher ? (
                      <span className="flex items-center gap-2 text-sm text-slate-700">
                        Class teacher: {classTeacher.profiles?.full_name ?? 'Teacher'} {statusBadge(classTeacher.status)}
                      </span>
                    ) : (
                      <Badge>No class teacher</Badge>
                    )}
                  </div>
                  {teacherOptions.length > 0 ? (
                    <div className="mt-3">
                      <DemoLock what="Assigning teachers">
                        <ActionForm
                          action={assignClassTeacherAction}
                          hidden={{ streamId: stream.id }}
                          submitLabel="Assign class teacher"
                          pendingLabel="Assigning…"
                          fields={[{ name: 'teacherId', label: 'Class teacher', type: 'select', required: true, placeholder: 'Choose a teacher', options: teacherOptions, defaultValue: classTeacher?.teacher_id ?? '' }]}
                        />
                      </DemoLock>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}

        {grades.length > 0 && teacherOptions.length > 0 ? (
          <div className="space-y-4 border-t border-slate-100 pt-6">
            <h3 className="text-sm font-semibold text-slate-900">Grade coordinators</h3>
            {grades.map((grade) => {
              const current = coordinatorFor(grade);
              return (
                <div key={grade}>
                  <p className="mb-2 text-sm text-slate-700">
                    {grade}: {current ? <>{current.profiles?.full_name ?? 'Teacher'} {statusBadge(current.status)}</> : 'none yet'}
                  </p>
                  <DemoLock what="Assigning coordinators">
                    <ActionForm
                      action={assignGradeCoordinatorAction}
                      hidden={{ institutionId, grade }}
                      submitLabel="Assign coordinator"
                      pendingLabel="Assigning…"
                      fields={[{ name: 'teacherId', label: 'Coordinator', type: 'select', required: true, placeholder: 'Choose a teacher', options: teacherOptions }]}
                    />
                  </DemoLock>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </Card>
  );
}
