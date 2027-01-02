import { UserMenu } from '../features/account/UserMenu'
import { SearchBox } from '../features/search/SearchBox'

/** Above every page. The pipeline board allows for its height, which is fixed. */
export function TopBar() {
  return (
    <header className="flex h-14 w-full max-w-[1560px] items-end pr-8 pl-3">
      <div className="flex w-full items-center justify-between gap-4">
        <SearchBox />
        <UserMenu />
      </div>
    </header>
  )
}
