import { MAX_CONTENT_LIMIT, MAX_TITLE_LIMIT } from '../constants';
import { MoodleApi } from '../moodle/MoodleApi';
import { deriveKeypair } from '../crypto/keypair';
import { PostService } from './PostService';
import { findKeyEnvelope } from '../codec/keyEnvelope';
import { Storage } from '../storage/Storage';
import { SignedPostTags } from '../codec/postTags';

export type Draft = { title: string; content: string; passphrase: string };
export type CommentDraft = Omit<Draft, 'title'> & { comment_for: string };

function validate(draft: Draft | CommentDraft) {
	if ('comment_for' in draft) {
		if (draft.comment_for.length === 0) {
			throw new Error(`Length of comment_for is 0.`);
		}
	} else {
		const title = draft.title;
		if (title.length > MAX_TITLE_LIMIT) {
			throw new Error(
				`Title is too long. Max length: ${MAX_TITLE_LIMIT}, actual: ${title.length}`,
			);
		}
	}

	const content = draft.content;
	if (content.length > MAX_CONTENT_LIMIT) {
		throw new Error(
			`Description is too long. Max length: ${MAX_CONTENT_LIMIT}, actual: ${content.length}`,
		);
	}
}

export async function publish(draft: Draft | CommentDraft): Promise<void> {
	validate(draft);

	const me = await MoodleApi.getInstance().getUserData();

	const registered = findKeyEnvelope(me.tags, me.userid);
	if (!registered) {
		throw new Error(
			'You have not set up a key yet. Reload the page to run setup.',
		);
	}

	const keys = await deriveKeypair(draft.passphrase, me.userid);
	if (keys.publicKeyB64u !== registered.public_key) {
		throw new Error('Wrong passphrase!');
	}

	// pin the parent post if current post is a comment
	if ('comment_for' in draft) {
		const cache = Storage.getCachedPosts();

		const comment_for_post = cache[draft.comment_for];
		if (!comment_for_post) {
			throw new Error('Parent post not found in cache; cannot pin/comment.');
		}

		const tags = SignedPostTags.encode(comment_for_post);
		if (tags.length === 0) {
			throw new Error('Parent post not found in cache; cannot pin/comment.');
		}

		await MoodleApi.getInstance().addInterests(tags);
	}

	await PostService.addPost(me, draft, keys.privateKey);
}
