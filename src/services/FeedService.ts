import { MoodleApi } from '../moodle/MoodleApi';
import { FeedPost, Post, PostBodySchema, SignedPost } from '../domain/schemas';
import { Storage } from '../storage/Storage';
import { extractKeyEnvelopeFromTags } from '../codec/keyEnvelope';
import { openPost, parsePostTags } from '../domain/post';
import { pinKey } from '../storage/pinKey';
import { PostChunkString, SignedPostTags } from '../codec/postTags';
import { tupleToBody } from '../domain/postWire';

export class FeedService {
	static async getFeed(): Promise<FeedPost[]> {
		const users =
			await MoodleApi.getInstance().getInterestedUsersForTag('moodle');
		console.log(users);

		const allTags: string[][] = [];

		for (const user of users) {
			const { tags, userid, name } = await MoodleApi.getInstance().getUserData(
				user.id,
			);

			Storage.addName(userid, name);

			try {
				let key = Storage.getPinnedKeys()[userid];
				if (!key) {
					const extracted = extractKeyEnvelopeFromTags(tags, userid);

					key = extracted.public_key;

					await pinKey(extracted.user_id, extracted.name, extracted.public_key);
				}

				if (!key) {
					throw new Error('User has no public key');
				}

				allTags.push(tags);
			} catch (e) {
				console.log(`Error for: ${user.user}`);
				console.error(e);
			}
		}

		const peekUserId = (signed: SignedPost) => {
			try {
				return PostBodySchema.parse(tupleToBody(JSON.parse(signed.payload)))
					.userid;
			} catch (error) {
				return undefined;
			}
		};

		console.log('All Tags:', allTags);

		const allPosts = allTags.map((p) => parsePostTags(p)).flat();

		console.log('All Posts:', allPosts);

		const pinnedKeys = Storage.getPinnedKeys();
		const names = Storage.getNames();

		const cache = Storage.getCachedPosts();

		const verified = new Map<string, Post>();

		for (const signed of allPosts) {
			const claimed = peekUserId(signed);
			if (!claimed) continue;
			const key = pinnedKeys[claimed];
			if (!key) continue;
			const name = names[claimed];
			if (!name) continue;
			const post = openPost(signed, {
				id: claimed,
				name: name,
				publicKey: key,
			});

			if (post) {
				verified.set(`${post.userid}:${post.id}`, post);
				cache[`${post.userid}:${post.id}`] = signed;
			}
		}

		Storage.setCachedPosts(cache);

		const missing = Object.keys(cache).filter((k) => !verified.has(k));

		const missingPosts = new Map<string, Post>();
		const missingPostTags: string[] = [];

		for (const m of missing) {
			const signed = cache[m];
			if (!signed) continue;
			const claimed = peekUserId(signed);
			if (!claimed) continue;
			const key = pinnedKeys[claimed];
			if (!key) continue;
			const name = names[claimed];
			if (!name) continue;
			const post = openPost(signed, {
				id: claimed,
				name: name,
				publicKey: key,
			});

			if (post) {
				missingPosts.set(`${post.userid}:${post.id}`, post);

				const tags = SignedPostTags.encode(signed);
				missingPostTags.push(...tags);
			}
		}

		const posts = [...verified.values(), ...missingPosts.values()];

		const feedPosts = this.buildPostTree(posts);

		console.log('Final Posts:', posts);

		if (missingPostTags.length > 0) {
			await MoodleApi.getInstance().addInterests(missingPostTags);
		}

		return feedPosts;
	}

	static buildPostTree(posts: Post[]): FeedPost[] {
		const postMap = new Map<string, FeedPost>();

		for (const post of posts) {
			postMap.set(`${post.userid}:${post.id}`, {
				...post,
				comments: [],
			});
		}

		const roots: FeedPost[] = [];

		for (const post of posts) {
			const node = postMap.get(`${post.userid}:${post.id}`)!;

			if (post.comment_for) {
				const parent = postMap.get(post.comment_for);

				if (parent) {
					parent.comments.push(node);
				} else {
					// omits comment if no root exists
				}
			} else {
				roots.push(node);
			}
		}

		function sortRecursively(nodes: FeedPost[]): void {
			nodes.sort((a, b) => b.created - a.created);

			for (const node of nodes) {
				sortRecursively(node.comments);
			}
		}

		sortRecursively(roots);

		return roots;
	}
}
