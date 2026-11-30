import { Link } from 'react-router'
import { Button } from './button'
import { Card, CardContent } from './card'
import PageHead from './PageHead'

// 작업 중인 평가 프로젝트가 없을 때 보여 주는 안내
export default function NoProject({ title }: { title: string }) {
  return (
    <div className="grid gap-6">
      <PageHead title={title} />
      <Card>
        <CardContent className="grid justify-items-start gap-4">
          <p className="text-muted-foreground">아직 평가 프로젝트가 없습니다. 고객사를 등록하고 평가 프로젝트를 만들어 주세요.</p>
          <Button asChild>
            <Link to="/companies">고객사 관리로 가기</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
