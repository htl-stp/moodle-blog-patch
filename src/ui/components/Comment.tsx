import {FeedPost, Post} from '../../domain/schemas';
import {sanitizeHTML} from '../sanitize';
import {openAddCommentModal} from "./addCommentModal";
import {useState} from "preact/hooks";

export function Comment({post}: { post: FeedPost }) {
    const [showComments, setShowComments] = useState(false);

    const date = new Date(post.created).toLocaleString('en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
    });

    return (
        <div class="comment-message" style="margin-top: 8px;">
            <div class="comment-message-meta me-3">
				<span class="user">
					<a
                        href={`https://moodle.htlstp.ac.at/user/view.php?id=${post.userid}`}
                    >
						{post.authorName}
					</a>{' '}
				</span>{' '}
                - <span class="time">{date}</span>
            </div>

            <div
                class="mb-content"
                style={{whiteSpace: 'pre-wrap'}}
                dangerouslySetInnerHTML={{
                    __html: sanitizeHTML(post.content),
                }}
            />

            <button onClick={() => openAddCommentModal(`${post.userid}:${post.id}`)}>
                Add Comment
            </button>

            {post.comments.length > 0 &&
                <button
                    onClick={() => {
                        setShowComments(!showComments);
                    }}>{showComments ? 'Hide' : 'Show'} Comments
				</button>
            }

            {showComments && post.comments && (
                <div style={{marginLeft: '25px'}}>
                    {post.comments.map((c) => (
                        <Comment key={`${c.userid}:${c.id}`} post={c}/>
                    ))}
                </div>
            )}
        </div>
    );
}
