import { Component } from "react";

type Props = {
  /** The view on screen; a change means it is about to be replaced. */
  viewKey: string;
  /** Called with the next key while the old view is still in the document. */
  onSwap: (nextKey: string) => void;
};

/**
 * The last look at a view before React removes it. An effect's cleanup is too
 * late: the view is detached by then, so its animations are gone and nothing can
 * tell how far its entrance had got. `getSnapshotBeforeUpdate` runs before the
 * first DOM change of the commit and has no hook equivalent, hence the class.
 */
export class BeforeSwap extends Component<Props> {
  getSnapshotBeforeUpdate(previous: Props): null {
    if (previous.viewKey !== this.props.viewKey) {
      this.props.onSwap(this.props.viewKey);
    }

    return null;
  }

  // React asks for this alongside getSnapshotBeforeUpdate.
  componentDidUpdate(): void {}

  render(): null {
    return null;
  }
}
