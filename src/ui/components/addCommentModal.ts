import type { CommentDraft, Draft } from '../../services/publishService';
import { MoodleModal, openModal } from '../modal';

const ADD_LINK = 'a[href$="/blog/edit.php?action=add"]';

const FORM_HTML = `
<form id="comment-add-form" class="mb-form">
	<div class="mb-field">
		<label for="post-content">Content</label>
		<textarea id="post-content" name="content" rows="15"></textarea>
	</div>
	<div class="mb-field">
		<label for="post-passphrase">Passphrase</label>
		<input type="password" id="post-passphrase" name="passphrase" autocomplete="off">
	</div>
</form>

<p style="text-align: center">Comments are <strong>permanent</strong> and cannot be edited or deleted!</p>

<style>
	.mb-field { display: flex; justify-content: space-between; align-items: start; padding-bottom: 8px; }
	.mb-field input, .mb-field textarea { width: 80%; }
</style>`;

function readDraft(form: HTMLFormElement): CommentDraft | null {
	const data = new FormData(form);
	const get = (key: string) => String(data.get(key) ?? '');

	const draft: CommentDraft = {
		content: get('content').trim(),
		passphrase: get('passphrase'),
		comment_for,
	};

	return draft.comment_for && draft.content && draft.passphrase ? draft : null;
}

type SubmitHandler = (draft: CommentDraft) => Promise<void>;

let modalPromise: Promise<MoodleModal> | undefined;
let onSubmit: SubmitHandler;
let comment_for: string;

function getModal() {
	modalPromise ??= openModal({
		title: 'Add Comment',
		body: FORM_HTML,
		large: true,
		show: false,
		removeOnClose: false,
		buttons: [
			{
				label: 'Submit',
				variant: 'primary',
				closeOnClick: false,
				onClick: async (modal, event) => {
					const button = (event.target as HTMLElement).closest('button')!;
					const form = modal
						.getRoot()[0]
						.querySelector('#comment-add-form') as HTMLFormElement;

					const draft = readDraft(form);
					if (!draft) {
						alert('Missing fields!');
						return false;
					}

					button.disabled = true;
					try {
						await onSubmit(draft);
					} finally {
						button.disabled = false;
						form.querySelector<HTMLInputElement>('[name=passphrase]')!.value =
							'';
					}

					return false;
				},
			},
		],
	});
	return modalPromise;
}

export function initAddCommentModal(handler: SubmitHandler) {
	onSubmit = handler;
}

export function openAddCommentModal(cmf: string) {
	if (onSubmit == null) {
		throw new Error('Submithandler not initizalized');
	}

	comment_for = cmf;

	void getModal().then((modal) => modal.show());
}
